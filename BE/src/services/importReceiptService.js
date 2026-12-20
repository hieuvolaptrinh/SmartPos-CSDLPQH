import { changeSupplier, resolveSupplier, supplierChanges } from "./supplierService.js";
import { Branch } from "../models/branchModel.js";
import { parseExcelFile, getCellValue } from "../utils/excelParser.js";
import { Product } from "../models/productModel.js";
import { branchProductService } from "./branchProductService.js";
import { ImportReceipt } from "../models/importReceiptModel.js";
import { BranchProduct } from "../models/branchProductModel.js";
import { StockMovement } from "../models/stockMovementModel.js";
import ApiError from "../utils/apiError.js";
import { inventoryValue } from "../utils/fifoInventory.js";
import { validateBranchAccess } from "../utils/branchSecurity.js";
import { loadReceipt, receiveBatch, changeExpectedDate, closeShort, updateOpenReceipt, deliveryDate } from "./receivingService.js";

const readNumber = (value) => {
  if (value === "") return NaN;
  return Number(value.replace(/^(\d{1,3})(,\d{3})+$/, group => group.replaceAll(",", "")));
};

const previewImportReceipt = async (fileBuffer, branchId) => {
  const items = parseExcelFile(fileBuffer).map((row, index) => {
    const price = getCellValue(row, ["Giá bán", "sale price"]);
    return {
      row: index + 2,
      barcode: getCellValue(row, ["Mã vạch", "Barcode", "Mã hàng", "Mã sản phẩm", "SKU"]),
      name: getCellValue(row, ["Tên hàng", "Tên sản phẩm", "name"]),
      quantity: readNumber(getCellValue(row, ["Số lượng", "Tồn kho", "quantity"])),
      importPrice: readNumber(getCellValue(row, ["Giá nhập", "Giá vốn", "import price"])),
      salePrice: price === "" ? null : readNumber(price),
    };
  });
  const validationErrors = [];
  const proposedPrices = new Map();
  const existing = branchId ? await Product.find({
    barcode: { $in: items.map(item => item.barcode).filter(Boolean) },
    status: "active",
  }).select("_id barcode name").lean() : [];
  const products = new Map(existing.map(product => [product.barcode, product]));
  const inventory = branchId ? await BranchProduct.findOne({ branchId }, "products").lean() : null;
  const stockByProduct = new Map((inventory?.products || []).map(item => [String(item.productId), item]));

  const incoming = new Map();
  for (const item of items) {
    const error = message => validationErrors.push(`Dòng ${item.row}: ${message}`);
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) error("Số lượng phải là số nguyên dương");
    if (!Number.isFinite(item.importPrice) || item.importPrice < 0) error("Giá vốn phải là số hợp lệ và không được âm");
    if (item.salePrice !== null) {
      if (!Number.isFinite(item.salePrice) || item.salePrice <= 0) error("Giá bán phải lớn hơn 0 hoặc để trống");
      if (proposedPrices.has(item.barcode) && proposedPrices.get(item.barcode) !== item.salePrice) {
        error("Cùng một mã hàng đang có nhiều giá bán khác nhau");
      }
      proposedPrices.set(item.barcode, item.salePrice);
    }
    if (branchId) {
      const product = products.get(item.barcode);
      if (!product) {
        error(item.barcode ? `Mã ${item.barcode} chưa có trong danh mục hoặc đã ngừng kinh doanh` : "Thiếu mã sản phẩm");
      } else {
        item.productId = product._id;
        item.name = product.name;
        const key = String(product._id);
        item.currentPrice = stockByProduct.get(key)?.salePrice ?? null;
        const totals = incoming.get(key) ?? { quantity: 0, value: 0 };
        totals.quantity += item.quantity;
        totals.value += item.quantity * item.importPrice;
        incoming.set(key, totals);
      }
    }
  }

  for (const item of items) {
    if (!item.productId || item.salePrice === null) continue;
    const key = String(item.productId);
    const stock = stockByProduct.get(key);
    const quantity = stock?.stock ?? 0;
    const priorValue = quantity === 0 ? 0
      : stock.avgCost != null ? quantity * stock.avgCost : inventoryValue(stock.stockLots);
    const totals = incoming.get(key);
    if (priorValue != null && Number.isFinite(totals.value) && totals.quantity > 0) {
      item.projectedAvgCost = (priorValue + totals.value) / (quantity + totals.quantity);
    }
  }
  if (!items.length) validationErrors.push("File không có dòng hàng");
  return {
    total: items.length,
    items,
    totalQuantity: items.reduce((sum, item) => sum + (item.quantity || 0), 0),
    totalAmount: items.reduce((sum, item) => sum + (item.quantity * item.importPrice || 0), 0),
    validationErrors,
  };
};

const importReceiptFromExcel = async (fileBuffer, user, { applyPrices = true, importKey, supplierId } = {}) => {
  const request = importKey ? { branchId: user.branchId, importKey } : null;
  const existing = request ? await ImportReceipt.findOne(request) : null;
  if (existing) return finishExcelImport(existing, user);

  const preview = await previewImportReceipt(fileBuffer, user.branchId);
  if (preview.validationErrors.length) throw new ApiError(400, preview.validationErrors.slice(0, 5).join(" | "));
  const prices = applyPrices ? [...new Map(preview.items
    .filter(item => item.salePrice !== null && item.salePrice !== item.currentPrice)
    .map(item => [String(item.productId), { productId: item.productId, salePrice: item.salePrice, oldPrice: item.currentPrice }])).values()] : [];
  let receipt;
  try {
    receipt = await create({
      branchId: user.branchId,
      supplierId,
      importKey,
      listProduct: preview.items,
      proposedPrices: prices,
    }, user);
  } catch (error) {
    if (error.code !== 11000 || !request) throw error;
    receipt = await ImportReceipt.findOne(request);
    if (!receipt) throw error;
  }
  return finishExcelImport(receipt, user);
};

const finishExcelImport = (receipt, user) => {
  if (receipt.status === "completed") return receipt;
  if (receipt.status === "processing") {
    throw new ApiError(409, "Phiếu đang được nhập kho. Vui lòng chờ rồi thử lại.");
  }
  return confirm(receipt._id, user);
};

// ============ SERVICE LOGIC ============
const getStats = async (branchId, period, startDate, endDate) => {
  return await ImportReceipt.getStats(branchId, period, startDate, endDate);
};

const getErrorStats = async (branchId) => {
  return await ImportReceipt.getErrorStats(branchId);
};

const create = async (data, user) => {
  // Validate user - should always exist due to authMiddleware
  // JWT payload contains userId, not _id
  const userId = user?._id || user?.userId;
  if (!user || !userId) {
    throw new ApiError(400, "Thông tin người dùng không hợp lệ. Vui lòng đăng nhập lại.");
  }

  // Validate branch access & ensure target branch exists and is active
  validateBranchAccess(user, data.branchId || null, "create import receipt");
  try {
    await Branch.findBranchById(data.branchId);
  } catch {
    throw new ApiError(400, "Chi nhánh không tồn tại hoặc đã ngưng hoạt động");
  }
  
  const order = await prepareOrder(data);
  return ImportReceipt.createImportReceipt({
    ...order, ...(data.supplierId === undefined ? { supplierName: data.supplierName || "" } : await resolveSupplier(data.supplierId, data.branchId)),
    branchId: data.branchId, createdBy: userId, status: "pending", isError: false,
    importKey: data.importKey, proposedPrices: data.proposedPrices, receivedAmount: 0,
  });
};

const prepareOrder = async (data) => {
  if (!data.listProduct || data.listProduct.length === 0) {
    throw new ApiError(400, "Danh sách sản phẩm không được rỗng");
  }

  // Fetch product details to enrich data
  const productIds = data.listProduct.map(item => item.productId);
  const products = await Product.find({ _id: { $in: productIds } }).select("name barcode status");
  const productMap = new Map(products.map(p => [p._id.toString(), p]));

  // Enrich and validate each product
  let calculatedTotal = 0;
  const enrichedProducts = data.listProduct.map((item, index) => {
    const product = productMap.get(item.productId.toString());
    if (!product || product.status === "inactive") {
      throw new ApiError(400, `Sản phẩm không tồn tại: ${item.productId}`);
    }

    if (!Number.isInteger(item.quantity) || item.quantity <= 0 || !Number.isFinite(item.importPrice) || item.importPrice < 0) throw new ApiError(400, "Số lượng hoặc giá nhập không hợp lệ");
    const subtotal = item.quantity * item.importPrice;
    if (!Number.isFinite(subtotal)) throw new ApiError(400, "Thành tiền không hợp lệ");
    calculatedTotal += subtotal;

    return {
      productId: item.productId,
      productName: item.productName || product.name,
      barcode: item.barcode || product.barcode || "",
      receivedQuantity: 0,
      quantity: item.quantity || 0,
      importPrice: item.importPrice || 0,
      subtotal: subtotal,
    };
  });

  if (!Number.isFinite(calculatedTotal)) throw new ApiError(400, "Tổng tiền không hợp lệ");
  return {
    note: data.note || "",
    expectedDeliveryDate: deliveryDate(data.expectedDeliveryDate),
    listProduct: enrichedProducts, totalAmount: calculatedTotal,
  };
};

const edit = async (id, data, user) => {
  const receipt = await loadReceipt(id, user);
  if (receipt.status !== "pending" || receipt.receivingBatches?.length) {
    throw new ApiError(409, "Chỉ được sửa phiếu chưa có đợt giao");
  }
  if (data.branchId && String(receipt.branchId) !== data.branchId) throw new ApiError(400, "Không thể đổi chi nhánh của phiếu");
  const order = await prepareOrder(data);
  const changes = await supplierChanges(receipt, data.supplierId, user);
  return updateOpenReceipt(receipt, data.revision, { ...order, ...changes, proposedPrices: [] });
};

const confirm = async (id, user, revision) => {
  const { receipt } = await receiveBatch(id, { revision }, user);
  if (!receipt.proposedPrices?.length) return receipt;
  const priceWarnings = [];
  const inventory = await BranchProduct.findOne({ branchId: receipt.branchId }, "products._id products.productId").lean()
    .catch(error => {
      console.error("[ImportReceipt] Lỗi đọc kho khi áp dụng giá bán:", error.message);
      return null;
    });
  const itemIds = new Map((inventory?.products || []).map(item => [String(item.productId), item._id]));
  const productNames = new Map(receipt.listProduct.map(item => [String(item.productId), item.productName]));
  const applyPrice = async (proposal) => {
    try {
      const itemId = itemIds.get(String(proposal.productId));
      if (!itemId) throw new ApiError(409, "Không tìm thấy dòng tồn kho để đổi giá");
      const { warning } = await branchProductService.updateSalePrice(
        itemId, proposal.salePrice, user, null, proposal.oldPrice ?? null,
      );
      return warning;
    } catch (error) {
      const productName = productNames.get(String(proposal.productId)) || proposal.productId;
      return `Chưa áp dụng giá cho ${productName}. ${error.message}`;
    }
  };

  const batchSize = 6;
  for (let offset = 0; offset < receipt.proposedPrices.length; offset += batchSize) {
    const results = await Promise.all(receipt.proposedPrices.slice(offset, offset + batchSize).map(applyPrice));
    priceWarnings.push(...results.filter(Boolean));
  }
  if (!priceWarnings.length) return receipt;
  return ImportReceipt.findByIdAndUpdate(id, { $set: { priceWarnings } }, { new: true });
};

const reverseImport = async (id, user, errorNote, markError = false) => {
  const receipt = await ImportReceipt.findById(id);
  if (!receipt) throw new ApiError(404, "Không tìm thấy phiếu nhập");
  validateBranchAccess(user, receipt.branchId, "reverse import receipt");
  if (["completed", "partially_received"].includes(receipt.status)) {
    throw new ApiError(409, "Phiếu đã nhập kho. Vui lòng lập điều chỉnh tồn kho để ghi nhận sai lệch.");
  }
  const updates = markError
    ? { isError: true, errorNote: errorNote || "", errorMarkedAt: new Date(), errorMarkedBy: user.userId || user._id }
    : { status: "cancelled", ...(errorNote ? { cancelReason: errorNote } : {}) };
  const updated = await ImportReceipt.findOneAndUpdate(
    { _id: id, status: "pending", isError: { $ne: true } },
    { $set: updates },
    { new: true, runValidators: true },
  );
  if (!updated) throw new ApiError(409, "Phiếu nhập đã đổi trạng thái hoặc đang được xử lý");
  return updated;
};

const cancel = (id, user, cancelReason = "") => reverseImport(id, user, cancelReason);
const markAsError = (id, errorNote, user) => reverseImport(id, user, errorNote, true);

const getAllErrorReceiptsPaginated = async (options, user) => {
  // Defense logic can be enhanced here if needed
  return await ImportReceipt.findAllErrorReceiptsPaginated(options);
};

const getAllErrorReceipts = async (filter, user) => {
  return await ImportReceipt.findAllErrorReceipts(filter);
};

const deleteErrorReceipt = async (id, user) => {
  const receipt = await ImportReceipt.findById(id);
  if (!receipt) {
    throw new ApiError(404, "Không tìm thấy hóa đơn");
  }
  validateBranchAccess(user, receipt.branchId, "delete error import receipt");
  if (!receipt.isError) {
    throw new ApiError(400, "Chỉ có thể xóa phiếu nhập đã được đánh dấu lỗi");
  }
  return await ImportReceipt.deleteErrorReceipt(id);
};

const getAllPaginated = async (options, user) => {
  // Defense: inject branchId if user is staff?
  // Controller usually handles this injection into `options` or passing `user`
  // Here we just pass options to Model
  if (user && user.role !== 'admin' && user.branchId) {
    options.branchId = user.branchId;
  }
  return await ImportReceipt.findAllImportReceiptsPaginated(options);
};

const getAll = async (filter, user) => {
  if (user && user.role !== 'admin' && user.branchId) {
    filter.branchId = user.branchId;
  }
  return await ImportReceipt.findAllImportReceipts(filter);
};

const getById = async (id, user) => {
  const receipt = await ImportReceipt.findImportReceiptById(id);
  if (user) {
     validateBranchAccess(user, receipt.branchId?._id || receipt.branchId, "view receipt");
  }
  return receipt;
};

const getByCode = async (code, user) => {
    const receipt = await ImportReceipt.findImportReceiptByCode(code);
    if (!receipt) throw new ApiError(404, "Không tìm thấy hóa đơn");
    if (user) {
        validateBranchAccess(user, receipt.branchId?._id || receipt.branchId, "view receipt");
    }
    return receipt;
};

const getByBarcode = async (barcode, user) => {
    const receipt = await ImportReceipt.findImportReceiptByBarcode(barcode);
     if (!receipt) throw new ApiError(404, "Không tìm thấy hóa đơn");
    if (user) {
        validateBranchAccess(user, receipt.branchId?._id || receipt.branchId, "view receipt");
    }
    return receipt;
};

const getByBranch = async (branchId, filter) => {
  return await ImportReceipt.findImportReceiptsByBranch(branchId, filter);
};

const getByDateRange = async (startDate, endDate, branchId) => {
  return await ImportReceipt.findImportReceiptsByDateRange(startDate, endDate, branchId);
};

const getTotalImport = async (period, branchId) => {
  // Need to calculate start/end date from period
  // For simplicity, delegating to helper inside model if present or calculating here
  // Model `getTotalImportByDateRange` expects startDate/endDate.
  // We can use `buildDateFilter` from utils/dateUtils in model, but here let's assume controller passed valid range
  // Wait, controller passes `period`.
  const { buildDateFilter } = await import("../utils/dateUtils.js");
  const dateFilter = buildDateFilter({ period });
  // dateFilter is like { createdAt: { $gte: ..., $lte: ... } }
  
  if (!dateFilter || !dateFilter.createdAt) {
      // fallback or error
      return { totalAmount: 0, count: 0 };
  }
  
  return await ImportReceipt.getTotalImportByDateRange(
      dateFilter.createdAt.$gte, 
      dateFilter.createdAt.$lte, 
      branchId
  );
};

export const importReceiptService = {
  changeSupplier,
  importReceiptFromExcel,
  previewImportReceipt,
  getStats,
  getErrorStats,
  create,
  confirm,
  edit,
  changeExpectedDate,
  closeShort,
  receiveBatch,
  cancel,
  markAsError,
  getAllErrorReceiptsPaginated,
  getAllErrorReceipts,
  deleteErrorReceipt,
  getAllPaginated,
  getAll,
  getById,
  getByCode,
  getByBarcode,
  getByBranch,
  getByDateRange,
  getTotalImport
};
