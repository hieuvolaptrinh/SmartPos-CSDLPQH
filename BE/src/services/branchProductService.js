import { ImportReceipt } from "../models/importReceiptModel.js";
import { BranchProduct } from "../models/branchProductModel.js";
import { Branch } from "../models/branchModel.js";
import { Product } from "../models/productModel.js";
import { StockAdjustment, ADJUSTMENT_REASONS } from "../models/stockAdjustmentModel.js";
import { StockMovement } from "../models/stockMovementModel.js";
import { PriceHistory } from "../models/priceHistoryModel.js";
import ApiError from "../utils/apiError.js";
import { inventoryValue } from "../utils/fifoInventory.js";
import {
  validateBranchAccess,
  buildSecureFilter,
} from "../utils/branchSecurity.js";

const getStats = async (branchId) => {
  try {
    return await BranchProduct.getStats(branchId);
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const getByBranch = async (branchId, options = {}, user = null) => {
  try {
    if (!branchId || branchId.trim() === "") {
      throw new ApiError(400, "Vui lòng chọn chi nhánh");
    }

    // Defense-in-depth: Validate branch access
    if (user) {
      validateBranchAccess(user, branchId, "view stock for");
    }

    await Branch.findBranchById(branchId);
    return await BranchProduct.findByBranch(branchId, options);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new Error(error.message || error);
  }
};

const getByProduct = async (productId, user = null) => {
  try {
    if (!productId || productId.trim() === "") {
      throw new ApiError(400, "Thiếu mã sản phẩm");
    }
    await Product.findProductById(productId);
    const stocks = await BranchProduct.findByProduct(productId);

    // Non-admin users can only see stock for their own branch
    if (user && user.role !== "admin") {
      if (!user.branchId) {
        return [];
      }
      return stocks.filter(
        (s) => s.branchId && String(s.branchId._id || s.branchId) === String(user.branchId)
      );
    }

    return stocks;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new Error(error.message || error);
  }
};

const getStock = async (branchId, productId) => {
  try {
    return await BranchProduct.getStock(branchId, productId);
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const setMinStock = async (branchId, productId, minStock) => {
  try {
    if (minStock < 0) {
      throw new ApiError(400, "Định mức tồn tối thiểu không được âm");
    }
    return await BranchProduct.setMinStock(branchId, productId, minStock);
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const getLowStock = async (branchId, user = null) => {
  try {
    if (!branchId || branchId.trim() === "") {
      throw new ApiError(400, "Vui lòng chọn chi nhánh");
    }

    // Defense-in-depth: Validate branch access
    if (user) {
      validateBranchAccess(user, branchId, "view low stock for");
    }

    return await BranchProduct.getLowStockByBranch(branchId);
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const getByBarcode = async (branchId, barcode, user = null) => {
  try {
    if (!branchId || branchId.trim() === "") {
      throw new ApiError(400, "Vui lòng chọn chi nhánh");
    }
    if (!barcode || barcode.trim() === "") {
      throw new ApiError(400, "Vui lòng nhập mã vạch");
    }

    // Defense-in-depth: Validate branch access
    if (user) {
      validateBranchAccess(user, branchId, "search stock for");
    }

    const result = await BranchProduct.findByBarcode(branchId, barcode);
    if (!result) {
      throw new ApiError(404, "Sản phẩm không có trong kho chi nhánh này");
    }
    return result;
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const checkStockAvailability = async (branchId, productId, quantity) => {
  try {
    const stock = await BranchProduct.getStock(branchId, productId);
    return {
      available: stock >= quantity,
      currentStock: stock,
      requested: quantity,
      shortage: stock < quantity ? quantity - stock : 0,
    };
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const getAll = async (options = {}, user = null) => {
  try {
    // Defense-in-depth: Apply secure filter if user provided
    if (user && user.role !== "admin" && user.branchId) {
      options.branchId = user.branchId;
    }
    return await BranchProduct.findAll(options);
  } catch (error) {
    throw new Error(error.message || error);
  }
};

/**
 * Get aggregated stock by product (sum across all branches)
 * Only for admin when viewing "All branches"
 */
const getAggregatedByProduct = async (options = {}) => {
  try {
    return await BranchProduct.findAggregatedByProduct(options);
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const create = async (data, user = null) => {
  try {
    // data: { branchId, items: [{ productId, stock, minStock }] }
    let { branchId, items, productId, stock, minStock } = data;

    if (!items && productId) {
      items = [{ productId, stock, minStock }];
    }

    if (!branchId || !items || items.length === 0) {
      throw new ApiError(400, "Vui lòng chọn chi nhánh và danh sách sản phẩm");
    }

    // Defense-in-depth: Validate branch access & referential integrity
    if (user) {
      validateBranchAccess(user, branchId, "create stock for");
    }

    try {
      await Branch.findBranchById(branchId);
    } catch {
      throw new ApiError(400, "Chi nhánh không tồn tại hoặc đã ngưng hoạt động");
    }

    const uniqueProductIds = [...new Set(items.map((i) => String(i.productId)))];
    const existingProductsCount = await Product.countDocuments({
      _id: { $in: uniqueProductIds },
    });
    if (existingProductsCount !== uniqueProductIds.length) {
      throw new ApiError(400, "Một hoặc nhiều sản phẩm trong danh sách không tồn tại");
    }

    return await BranchProduct.bulkUpdateStock(branchId, items);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new Error(error.message || error);
  }
};

/**
 * Create a new product and add it to a specific branch's stock
 * Admin & Manager - for creating products directly for a specific branch
 * @param {Object} data - Product data + branch info
 * @param {Object} user - User making the request
 */
const createProductWithStock = async (data, user = null) => {
  try {
    const {
      // Product fields
      name,
      barcode,
      categoryId,
      unit,
      currentSalePrice,
      status,
      desc,
      note,
      images,
      // Branch stock fields
      branchId: requestedBranchId,
      productCode,
      salePrice,
      importPrice,
      minStock = 10,
      stock = 0, // Initial stock quantity, default to 0
    } = data;

    const branchId =
      user && user.role !== "admin" && user.branchId
        ? user.branchId
        : requestedBranchId;

    if (!branchId) {
      throw new ApiError(400, "Chi nhánh (Branch ID) là bắt buộc");
    }

    if (user) {
      validateBranchAccess(user, branchId, "create product with stock for");
    }

    if (!name || !categoryId || !unit) {
      throw new ApiError(400, "Vui lòng nhập đầy đủ tên sản phẩm, danh mục và đơn vị tính");
    }

    const parsedStock = Number(stock ?? 0);
    if (!Number.isInteger(parsedStock) || parsedStock < 0) {
      throw new ApiError(400, "Tồn kho ban đầu phải là số nguyên không âm");
    }

    const parsedMinStock = Number(minStock ?? 10);
    if (!Number.isInteger(parsedMinStock) || parsedMinStock < 0) {
      throw new ApiError(400, "Định mức tồn kho tối thiểu phải là số nguyên không âm");
    }

    const parsedSalePrice = Number(salePrice ?? currentSalePrice ?? 0);
    const parsedImportPrice = Number(importPrice ?? 0);
    if (parsedSalePrice < 0 || parsedImportPrice < 0) {
      throw new ApiError(400, "Giá bán và giá nhập không được âm");
    }

    // Import Product model dynamically to avoid circular dependency
    const { Product: ProductModel } = await import("../models/productModel.js");
    const { Category } = await import("../models/categoryModel.js");

    // Auto-generate barcode (ID) if not provided, or check duplicate if provided
    let normalizedBarcode = barcode ? String(barcode).trim() : "";
    if (normalizedBarcode) {
      const existingByBarcode = await ProductModel.findProductByBarcode(normalizedBarcode);
      if (existingByBarcode) {
        throw new ApiError(400, `Mã sản phẩm (Barcode) "${normalizedBarcode}" đã tồn tại`);
      }
    } else {
      normalizedBarcode = await ProductModel.generateNextBarcode();
    }

    // Validate category exists
    await Category.findCategoryById(categoryId);

    // Validate branch exists
    await Branch.findBranchById(branchId);

    // Always use barcode as the product ID/code (productCode)
    const finalProductCode = normalizedBarcode;

    // Create Product first
    const productData = {
      name,
      barcode: normalizedBarcode,
      categoryId,
      unit,
      currentSalePrice: currentSalePrice || salePrice || 0,
      status: status || "active",
      desc: desc || note || "",
      images,
    };

    const product = await ProductModel.createProduct(productData);

    // Calculate initial stock (already validated non-negative integer)
    const initialStock = parsedStock;

    // Initialize stock through the same FIFO path as later stock adjustments.
    await BranchProduct.bulkUpdateStock(branchId, [{ productId: product._id,
      stock: initialStock, minStock: parsedMinStock, importPrice: parsedImportPrice }]);
    const branchDoc = await BranchProduct.findOneAndUpdate(
      { branchId, "products.productId": product._id },
      { $set: { "products.$.productCode": finalProductCode, "products.$.salePrice": parsedSalePrice,
        "products.$.lastImportPrice": parsedImportPrice, "products.$.note": note || desc || null } },
      { new: true, runValidators: true },
    );
    const branchItem = branchDoc.products.find(item => String(item.productId) === String(product._id));

    return {
      product,
      branchProduct: {
        branchId,
        productId: product._id,
        productCode: finalProductCode,
        stock: initialStock,
        minStock: parsedMinStock,
        salePrice: parsedSalePrice,
        lastImportPrice: parsedImportPrice,
        stockLots: branchItem.stockLots,
        inventoryValue: inventoryValue(branchItem.stockLots),
        costingMethod: "FIFO",
        note: note || desc || null,
      },
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new Error(error.message || error);
  }
};

const update = async (id, data, user) => {
  const inventory = await BranchProduct.findOne({ branchId: user.branchId, "products._id": id });
  if (!inventory) throw new ApiError(404, "Không tìm thấy bản ghi tồn kho");
  validateBranchAccess(user, inventory.branchId, "update stock");

  const item = inventory.products.id(id);
  if (data.stock !== undefined && data.openingLots !== undefined) {
    throw new ApiError(400, "Vui lòng điều chỉnh số lượng và đối soát lô đầu kỳ riêng");
  }
  if (data.salePrice !== undefined || data.lastImportPrice !== undefined || data.productCode !== undefined) {
    throw new ApiError(400, "Dùng chức năng đặt giá bán hoặc lập phiếu nhập để cập nhật giá");
  }
  if (data.openingLots !== undefined) {
    return BranchProduct.reconcileOpeningLots(inventory.branchId, item.productId, data.openingLots);
  }
  if (data.stock === undefined) throw new ApiError(400, "Thiếu số lượng tồn kho thực tế");

  const previousStock = item.stock;
  const newStock = data.stock;
  if (!Number.isInteger(newStock) || newStock < 0) throw new ApiError(400, "Tồn kho phải là số nguyên không âm");
  if (data.expectedStock !== undefined && data.expectedStock !== previousStock) {
    throw new ApiError(409, "Tồn kho đã thay đổi. Vui lòng tải lại trước khi điều chỉnh.");
  }
  if (previousStock === newStock) return inventory;

  const reason = ADJUSTMENT_REASONS.includes(data.adjustmentReason) ? data.adjustmentReason : "stocktake";
  const note = typeof data.adjustmentNote === "string" ? data.adjustmentNote.trim() : "";
  if (note.length > 500) throw new ApiError(400, "Ghi chú tối đa 500 ký tự");
  const sourceCode = typeof data.sourceReceiptCode === "string" ? data.sourceReceiptCode.trim() : "";
  const source = sourceCode ? await ImportReceipt.findOne({
    code: sourceCode,
    branchId: inventory.branchId,
    isError: { $ne: true },
    status: { $in: ["completed", "partially_received"] },
    $or: [
      { "receivingBatches.0": { $exists: false }, "listProduct.productId": item.productId },
      { listProduct: { $elemMatch: { productId: item.productId, receivedQuantity: { $gt: 0 } } } },
    ],
  }, "_id code").lean() : null;
  if (sourceCode && !source) throw new ApiError(400, "Phiếu phải thuộc chi nhánh và đã thực nhập sản phẩm này");

  const productDoc = await Product.findById(item.productId).select("name barcode").lean();
  const result = await BranchProduct.adjustStock(inventory.branchId, item.productId, newStock, item.avgCost ?? undefined, previousStock);
  const adjustment = {
    branchId: inventory.branchId,
    productId: item.productId,
    productName: productDoc?.name || "",
    productCode: item.productCode || productDoc?.barcode || "",
    previousStock,
    newStock,
    difference: newStock - previousStock,
    reason,
    note,
    sourceReceiptCode: source?.code,
    adjustedBy: user.userId || user._id,
  };
  await StockAdjustment.create(adjustment);
  await StockMovement.create({
    branchId: adjustment.branchId,
    productId: adjustment.productId,
    productName: adjustment.productName,
    productCode: adjustment.productCode,
    type: "adjustment",
    qty: adjustment.difference,
    previousStock,
    newStock,
    unitCost: item.avgCost ?? null,
    refId: source?._id,
    refCode: source?.code,
    note,
    createdBy: adjustment.adjustedBy,
  });
  return result;
};

const deleteStock = async (id) => {
  try {
    const branchProduct = await BranchProduct.findOne({ "products._id": id });
    if (!branchProduct) throw new ApiError(404, "Không tìm thấy bản ghi tồn kho");

    const item = branchProduct.products.id(id);
    if (item && item.stock > 0) {
      throw new ApiError(
        400,
        "Không thể xóa sản phẩm đang còn tồn kho tại chi nhánh. Vui lòng điều chỉnh tồn kho về 0 trước khi xóa.",
      );
    }

    const result = await BranchProduct.findOneAndUpdate(
      { "products._id": id },
      { $pull: { products: { _id: id } } },
      { new: true },
    );
    if (!result) throw new Error("Không tìm thấy bản ghi tồn kho");
    return result;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new Error(error.message || error);
  }
};

const updateNote = async (id, note, user = null, branchId = null) => {
  try {
    // First, find the document to check branch access
    const branchProduct = await BranchProduct.findOne({ branchId: user?.branchId || branchId, "products._id": id });
    if (!branchProduct) throw new Error("Không tìm thấy bản ghi tồn kho");

    // Defense-in-depth: Validate branch access
    if (user) {
      // Admin: phải truyền branchId và branchId phải khớp với record
      if (user.role === "admin") {
        if (!branchId) {
          throw new ApiError(400, "Quản trị viên cần chọn chi nhánh cho thao tác này");
        }
        // Validate branchId khớp với record
        if (branchId.toString() !== branchProduct.branchId.toString()) {
          throw new ApiError(
            400,
            "Chi nhánh không khớp với bản ghi tồn kho",
          );
        }
      } else {
        // Staff: validate branch access bằng branchId của user
        validateBranchAccess(user, branchProduct.branchId, "update note for");
      }
    }

    return await BranchProduct.updateNote(branchProduct.branchId, id, note);
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const updateSalePrice = async (id, salePrice, user, branchId = null, expectedOldPrice) => {
  const price = Number(salePrice);
  if (!Number.isFinite(price) || price <= 0) throw new ApiError(400, "Giá bán phải là số lớn hơn 0");
  if (user?.role !== "manager") throw new ApiError(403, "Chỉ quản lý chi nhánh được đặt giá bán");

  const inventory = await BranchProduct.findOne({ branchId: user?.branchId || branchId, "products._id": id });
  if (!inventory) throw new ApiError(404, "Không tìm thấy bản ghi tồn kho");
  validateBranchAccess(user, inventory.branchId, "update sale price");

  const item = inventory.products.id(id);
  const oldPrice = item.salePrice ?? null;
  if (expectedOldPrice !== undefined && expectedOldPrice !== oldPrice) {
    if (price === oldPrice) return { record: inventory, warning: null };
    throw new ApiError(409, "Giá bán đã thay đổi kể từ lúc tạo phiếu nhập");
  }
  if (oldPrice === price) return { record: inventory, warning: null };

  const avgCost = item.avgCost ?? 0;
  const isBelowCost = avgCost > 0 && price < avgCost;
  const updated = await BranchProduct.updateSalePrice(inventory.branchId, id, price, oldPrice);
  if (!updated) throw new ApiError(409, "Giá bán vừa thay đổi. Vui lòng thử lại.");

  try {
    const product = await Product.findById(item.productId).select("name barcode").lean();
    await PriceHistory.create({
      branchId: inventory.branchId,
      productId: item.productId,
      productName: product?.name || "",
      productCode: item.productCode || product?.barcode || "",
      oldPrice,
      newPrice: price,
      avgCostAtChange: avgCost,
      isBelowCost,
      changedBy: user.userId || user._id,
    });
  } catch (error) {
    await BranchProduct.updateSalePrice(inventory.branchId, id, oldPrice, price);
    throw error;
  }

  const warning = isBelowCost
    ? `Giá bán mới (${price.toLocaleString("vi-VN")}đ) thấp hơn giá vốn bình quân (${Math.round(avgCost).toLocaleString("vi-VN")}đ).`
    : null;
  return { record: updated, warning };
};

const setProductSalePrice = async (productId, salePrice, user) => {
  if (user?.role !== "manager") throw new ApiError(403, "Chỉ quản lý chi nhánh được đặt giá bán");
  if (!Number.isFinite(Number(salePrice)) || Number(salePrice) <= 0) {
    throw new ApiError(400, "Giá bán phải là số lớn hơn 0");
  }
  const product = await Product.findProductById(productId);
  const item = await BranchProduct.ensureProductInBranch(user.branchId, product);
  return updateSalePrice(item._id, salePrice, user);
};

const updateMinStock = async (id, minStock, user = null, branchId = null) => {
  try {
    if (minStock < 0) {
      throw new ApiError(400, "Định mức tồn tối thiểu không được âm");
    }

    // First, find the document to check branch access
    const branchProduct = await BranchProduct.findOne({ branchId: user?.branchId || branchId, "products._id": id });
    if (!branchProduct) throw new Error("Không tìm thấy bản ghi tồn kho");

    // Defense-in-depth: Validate branch access
    if (user) {
      // Admin: phải truyền branchId và branchId phải khớp với record
      if (user.role === "admin") {
        if (!branchId) {
          throw new ApiError(400, "Quản trị viên cần chọn chi nhánh cho thao tác này");
        }
        // Validate branchId khớp với record
        if (branchId.toString() !== branchProduct.branchId.toString()) {
          throw new ApiError(
            400,
            "Chi nhánh không khớp với bản ghi tồn kho",
          );
        }
      } else {
        // Staff: validate branch access bằng branchId của user
        validateBranchAccess(
          user,
          branchProduct.branchId,
          "update min stock for",
        );
      }
    }

    return await BranchProduct.updateMinStock(branchProduct.branchId, id, minStock);
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const updateStatus = async (id, status, user = null, branchId = null) => {
  try {
    if (!["active", "inactive"].includes(status)) {
      throw new ApiError(400, "Giá trị trạng thái không hợp lệ");
    }

    // First, find the document to check branch access
    const branchProduct = await BranchProduct.findOne({ branchId: user?.branchId || branchId, "products._id": id });
    if (!branchProduct) throw new Error("Không tìm thấy bản ghi tồn kho");

    // Defense-in-depth: Validate branch access
    if (user) {
      // Admin: phải truyền branchId và branchId phải khớp với record
      if (user.role === "admin") {
        if (!branchId) {
          throw new ApiError(400, "Quản trị viên cần chọn chi nhánh cho thao tác này");
        }
        // Validate branchId khớp với record
        if (branchId.toString() !== branchProduct.branchId.toString()) {
          throw new ApiError(
            400,
            "Chi nhánh không khớp với bản ghi tồn kho",
          );
        }
      } else {
        // Staff: validate branch access bằng branchId của user
        validateBranchAccess(
          user,
          branchProduct.branchId,
          "update status for",
        );
      }
    }

    return await BranchProduct.updateStatus(branchProduct.branchId, id, status);
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const getAdjustments = async (options = {}, user = null) => {
  try {
    const queryOptions = { ...options };
    if (user && user.role !== "admin") {
      if (!user.branchId) {
        throw new ApiError(403, "Tài khoản chưa được phân công chi nhánh");
      }
      queryOptions.branchId = user.branchId;
    }
    return await StockAdjustment.findPaginated(queryOptions);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new Error(error.message || error);
  }
};

const getMovements = async (options = {}, user = null) => {
  try {
    const queryOptions = { ...options };
    if (user && user.role !== "admin") {
      if (!user.branchId) {
        throw new ApiError(403, "Tài khoản chưa được phân công chi nhánh");
      }
      queryOptions.branchId = user.branchId;
    }
    return await StockMovement.findPaginated(queryOptions);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new Error(error.message || error);
  }
};

const getPriceHistory = async (options = {}, user = null) => {
  try {
    const queryOptions = { ...options };
    if (user && user.role !== "admin") {
      if (!user.branchId) {
        throw new ApiError(403, "Tài khoản chưa được phân công chi nhánh");
      }
      queryOptions.branchId = user.branchId;
    }
    return await PriceHistory.findPaginated(queryOptions);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new Error(error.message || error);
  }
};

export const branchProductService = {
  getStats,
  getAll,
  getAggregatedByProduct,
  getByBranch,
  getByProduct,
  getStock,
  setMinStock,
  getLowStock,
  getByBarcode,
  checkStockAvailability,
  create,
  createProductWithStock,
  update,
  deleteStock,
  updateNote,
  updateSalePrice,
  setProductSalePrice,
  updateMinStock,
  updateStatus,
  getAdjustments,
  getMovements,
  getPriceHistory,
};
