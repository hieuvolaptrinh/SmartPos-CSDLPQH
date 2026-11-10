import { Receipt } from "../models/receiptModel.js";
import { Product } from "../models/productModel.js";
import { BranchProduct } from "../models/branchProductModel.js";
import { Branch } from "../models/branchModel.js";
import ApiError from "../utils/apiError.js";
import { payosService } from "./payosService.js";
import { socketService } from "./socketService.js";
import {
  validateBranchAccess,
  buildSecureFilter,
  validateRecordAccess,
} from "../utils/branchSecurity.js";
import { getDateRange } from "../utils/dateUtils.js";

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

// Helper: Get branch PayOS credentials
const getBranchPayOSCredentials = async (branchId) => {
  const branch = await Branch.findBranchById(branchId);

  const credentials = {
    PAYOS_CLIENT_ID: branch.PAYOS_CLIENT_ID,
    PAYOS_API_KEY: branch.PAYOS_API_KEY,
    PAYOS_CHECKSUM_KEY: branch.PAYOS_CHECKSUM_KEY,
  };

  const hasBranchKeys =
    credentials.PAYOS_CLIENT_ID &&
    credentials.PAYOS_API_KEY &&
    credentials.PAYOS_CHECKSUM_KEY;

  const hasFallbackKeys =
    process.env.PAYOS_CLIENT_ID &&
    process.env.PAYOS_API_KEY &&
    process.env.PAYOS_CHECKSUM_KEY;

  return {
    branch,
    credentials: hasBranchKeys ? credentials : null,
    isConfigured: Boolean(hasBranchKeys || hasFallbackKeys),
  };
};

// Helper: Cancel PayOS link silently (ignore errors)
const cancelPayOSLinkSilently = async (orderCode, reason, credentials) => {
  try {
    await payosService.cancelPaymentLink(orderCode, reason, credentials);
    return true;
  } catch (e) {
    return false;
  }
};

// Helper: Populate receipt with branch and user info for response
const populateReceipt = async (receiptId) => {
  return Receipt.findById(receiptId)
    .populate("branchId", "branchName address")
    .populate("createdBy", "userName name")
    .lean();
};

// One atomic stock update reserves FIFO lots for all lines, including duplicates.
const reserveReceiptStock = (branchId, items) => BranchProduct.reserveReceiptItems(branchId, items);
const restoreReceiptStock = (branchId, items) => BranchProduct.restoreReceiptItems(branchId, items);
const totalCost = items => items.some(item => item.costOfGoodsSold == null)
  ? null : items.reduce((sum, item) => sum + item.costOfGoodsSold, 0);

const completePaidReceipt = async (receipt) => {
  const branchId = receipt.branchId._id || receipt.branchId;
  const claimed = await Receipt.findOneAndUpdate(
    { _id: receipt._id, status: { $in: ["draft", "pending"] }, isError: { $ne: true } },
    { $set: { status: "processing", "paymentInfo.status": "paid" } },
    { new: true }
  );
  if (!claimed) return false;

  let reserved = [];
  try {
    reserved = await reserveReceiptStock(branchId, receipt.listProduct);
    await Receipt.findByIdAndUpdate(receipt._id, { $set: { status: "completed", listProduct: reserved, totalCostOfGoodsSold: totalCost(reserved) } });
  } catch (error) {
    if (reserved.length) await restoreReceiptStock(branchId, reserved);
    await Receipt.findByIdAndUpdate(receipt._id, {
      $set: { status: "stock_error", "paymentInfo.status": "paid" },
    });
    throw error;
  }

  try {
    socketService.broadcastPaymentSuccess(String(branchId), {
      receiptCode: receipt.code,
      amount: receipt.totalAmount,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error(`[Receipt] Socket notification failed for ${receipt.code}`, error);
  }
  return true;
};

// ============================================================================
// QR PREVIEW FUNCTIONS (NEW FLOW - Creates draft receipt)
// ============================================================================

/**
 * Create QR preview for transfer payment
 * Creates a draft receipt + PayOS link
 * Draft receipts are auto-deleted after 15 minutes
 */
const createQRPreview = async (data, user) => {
  try {
    // 1. Validate branchId
    const branchId = data.branchId;
    if (!branchId) {
      throw new ApiError(400, "branchId is required");
    }

    // 2. Validate branch access
    validateBranchAccess(user, branchId, "create QR preview for");

    // 3. Get branch and validate PayOS config
    const { credentials, isConfigured } = await getBranchPayOSCredentials(
      branchId
    );
    if (!isConfigured) {
      throw new ApiError(
        400,
        "Chi nhánh chưa cấu hình PayOS. Vui lòng liên hệ quản trị viên."
      );
    }

    // 4. Validate listProduct
    if (!Array.isArray(data.listProduct) || data.listProduct.length === 0) {
      throw new ApiError(400, "Danh sách sản phẩm không được trống");
    }

    // 5. Prepare product list, verify stock availability, and calculate total
    const listProduct = [];
    let totalAmount = 0;
    const requestedQuantities = new Map();

    for (const item of data.listProduct) {
      if (!item.productId) {
        throw new ApiError(400, "productId không được trống");
      }
      if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
        throw new ApiError(400, "Số lượng sản phẩm phải là số nguyên lớn hơn 0");
      }
      if (
        item.salePrice === undefined ||
        item.salePrice === null ||
        item.salePrice < 0
      ) {
        throw new ApiError(400, "Giá sản phẩm không hợp lệ");
      }

      // Validate product exists and is active
      const product = await Product.findProductById(item.productId);
      if (product.status === "inactive") {
        throw new ApiError(400, `Sản phẩm "${product.name}" đã ngừng kinh doanh`);
      }

      // Check branch stock availability before generating QR code
      const productInfo = await BranchProduct.getProductInfo(
        branchId,
        item.productId
      );
      if (productInfo.status === "inactive") {
        throw new ApiError(
          400,
          `Sản phẩm "${product.name}" đã ngừng bán tại chi nhánh này`
        );
      }

      const key = String(product._id);
      const nextTotalQty = (requestedQuantities.get(key) || 0) + item.quantity;
      requestedQuantities.set(key, nextTotalQty);

      if ((productInfo.stock ?? 0) < nextTotalQty) {
        throw new ApiError(
          400,
          `Sản phẩm "${product.name}" không đủ tồn kho (Tồn hiện tại: ${productInfo.stock ?? 0}, yêu cầu: ${nextTotalQty})`
        );
      }

      listProduct.push({
        productId: product._id,
        productName: item.productName || product.name,
        quantity: item.quantity,
        salePrice: item.salePrice,
      });

      totalAmount += item.salePrice * item.quantity;
    }

    if (totalAmount <= 0) {
      throw new ApiError(400, "Tổng tiền phải lớn hơn 0");
    }

    // 6. Generate PayOS payment link
    const orderCode = payosService.generateOrderCode();
    const baseUrl = process.env.CLIENT_URL || "http://localhost:3000";
    const paymentDescription = `HD${orderCode}`.slice(0, 25);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

    let paymentResult;
    try {
      paymentResult = await payosService.createPaymentLink(
        {
          orderCode,
          amount: Math.round(totalAmount),
          description: paymentDescription,
          returnUrl: `${baseUrl}/trang-quan-ly/hoa-don`,
          cancelUrl: `${baseUrl}/trang-quan-ly/hoa-don`,
          expiredAt: expiresAt,
        },
        credentials
      );
    } catch (payosError) {
      console.error("[QR Preview] PayOS error:", payosError.message);
      throw new ApiError(500, `Lỗi tạo mã QR: ${payosError.message}`);
    }

    if (!paymentResult?.success || !paymentResult?.data) {
      throw new ApiError(500, "Không thể tạo mã QR thanh toán");
    }

    // 7. Create draft receipt in database
    const receiptData = {
      branchId,
      createdBy: user.userId,
      listProduct,
      totalAmount: Math.round(totalAmount),
      customerPaid: Math.round(totalAmount), // Transfer: customerPaid = totalAmount
      paymentMethod: "transfer",
      status: "draft", // Draft status - not visible in lists
      paymentInfo: {
        orderCode,
        linkId: paymentResult.data.paymentLinkId,
        qrCode: paymentResult.data.qrCode,
        checkoutUrl: paymentResult.data.checkoutUrl,
        accountNumber: paymentResult.data.accountNumber,
        accountName: paymentResult.data.accountName,
        bin: paymentResult.data.bin,
        amount: Math.round(totalAmount),
        description: paymentDescription,
        status: "pending",
      },
    };

    const receipt = await Receipt.createReceipt(receiptData);

    console.log(`[QR Preview] Created: ${receipt.code}`);

    return {
      orderCode,
      receiptCode: receipt.code,
      receiptId: receipt._id,
      totalAmount: receipt.totalAmount,
      paymentInfo: receipt.paymentInfo,
      expiresAt,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error("[QR Preview] Create error:", error);
    throw new ApiError(500, error.message || "Lỗi tạo mã QR thanh toán");
  }
};

/**
 * Cancel QR preview - Delete draft receipt
 */
const cancelQRPreview = async (orderCode, user) => {
  try {
    const receipt = await Receipt.findReceiptByOrderCode(orderCode);

    if (!receipt) {
      return { success: true, message: "Receipt not found or already deleted" };
    }

    if (receipt.status !== "draft") {
      return { success: true, message: "Receipt already confirmed" };
    }

    const branchId = receipt.branchId._id || receipt.branchId;
    validateBranchAccess(user, branchId, "cancel QR preview for");

    // Cancel PayOS link (best effort)
    try {
      const { credentials } = await getBranchPayOSCredentials(branchId);
      await cancelPayOSLinkSilently(orderCode, "User cancelled", credentials);
    } catch (e) {
      // Silent fail
    }

    await Receipt.findByIdAndDelete(receipt._id);

    return { success: true, message: "QR preview deleted" };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error("[QR Preview] Cancel error");
    throw new ApiError(500, error.message || "Lỗi hủy mã QR");
  }
};

/**
 * Get QR preview data by orderCode
 */
const getQRPreview = async (orderCode, user) => {
  try {
    const receipt = await Receipt.findReceiptByOrderCode(orderCode);

    if (!receipt) {
      throw new ApiError(404, "Mã QR không tồn tại hoặc đã hết hạn");
    }

    const branchId = receipt.branchId._id || receipt.branchId;
    validateBranchAccess(user, branchId, "view QR preview for");

    const createdAt = new Date(receipt.createdAt);
    const expiresAt = new Date(createdAt.getTime() + 15 * 60 * 1000);

    if (new Date() > expiresAt && receipt.status === "draft") {
      throw new ApiError(404, "Mã QR đã hết hạn");
    }

    return {
      orderCode: receipt.paymentInfo?.orderCode || orderCode,
      receiptCode: receipt.code,
      receiptId: receipt._id,
      totalAmount: receipt.totalAmount,
      listProduct: receipt.listProduct,
      paymentInfo: receipt.paymentInfo,
      expiresAt,
      status: receipt.status,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(500, error.message || "Lỗi lấy thông tin mã QR");
  }
};

/**
 * Confirm QR preview - Updates draft receipt to pending
 * Called when staff clicks "Hoàn thành" in QR preview dialog
 */
const confirmQRPreview = async (orderCode, user) => {
  try {
    const receipt = await Receipt.findReceiptByOrderCode(orderCode);

    if (!receipt) {
      throw new ApiError(404, "Mã QR không tồn tại hoặc đã hết hạn");
    }

    const branchId = receipt.branchId._id || receipt.branchId;
    validateBranchAccess(user, branchId, "confirm QR preview for");

    if (receipt.status === "completed") {
      return receipt;
    }

    if (receipt.status === "cancelled") {
      throw new ApiError(400, "Mã QR đã bị hủy");
    }

    if (receipt.status === "pending") {
      return receipt;
    }

    const createdAt = new Date(receipt.createdAt);
    const expiresAt = new Date(createdAt.getTime() + 15 * 60 * 1000);

    if (new Date() > expiresAt) {
      await Receipt.updateStatus(receipt._id, "cancelled");
      await Receipt.findByIdAndUpdate(receipt._id, {
        "paymentInfo.status": "expired",
      });
      throw new ApiError(400, "Mã QR đã hết hạn. Vui lòng tạo mã QR mới.");
    }

    const updatedReceipt = await Receipt.findByIdAndUpdate(
      receipt._id,
      { status: "pending" },
      { new: true }
    )
      .populate("branchId", "branchName address")
      .populate("createdBy", "userName name")
      .lean();

    return updatedReceipt;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(500, error.message || "Lỗi xác nhận hóa đơn");
  }
};

/**
 * Update QR preview - Cancel old draft and create new one
 */
const updateQRPreview = async (orderCode, data, user) => {
  try {
    const oldReceipt = await Receipt.findReceiptByOrderCode(orderCode);
    const branchId = oldReceipt
      ? oldReceipt.branchId._id || oldReceipt.branchId
      : data.branchId;

    if (!branchId) {
      throw new ApiError(400, "branchId is required");
    }

    await cancelQRPreview(orderCode, user);

    return await createQRPreview(
      {
        branchId,
        listProduct: data.listProduct,
      },
      user
    );
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(500, error.message || "Lỗi cập nhật mã QR");
  }
};

// ============================================================================
// RECEIPT CRUD FUNCTIONS
// ============================================================================

const getStats = async (branchId, period, startDate, endDate) => {
  try {
    return await Receipt.getStats(branchId, period, startDate, endDate);
  } catch (error) {
    throw new Error(error.message || error);
  }
};

/**
 * Create receipt (for cash payment only in new flow)
 * Transfer payments use createQRPreview -> confirmQRPreview flow
 */
const create = async (data, user) => {
  try {
    // Defense-in-depth: Double check branch access
    validateBranchAccess(user, data.branchId, "create receipt for");

    // Validate branch exists
    const branch = await Branch.findBranchById(data.branchId);

    const listProduct = [];
    let totalAmount = 0;
    const requestedQuantities = new Map();

    // Validate and prepare product list
    for (const item of data.listProduct) {
      if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
        throw new ApiError(400, "Số lượng sản phẩm phải là số nguyên lớn hơn 0");
      }

      const product = await Product.findProductById(item.productId);
      if (product.status === "inactive") {
        throw new ApiError(400, `Sản phẩm "${product.name}" đã ngừng kinh doanh`);
      }

      // Get price & stock from BranchProduct or Product
      const productInfo = await BranchProduct.getProductInfo(
        data.branchId,
        item.productId
      );
      if (productInfo.status === "inactive") {
        throw new ApiError(
          400,
          `Sản phẩm "${product.name}" đã ngừng bán tại chi nhánh này`
        );
      }

      const key = String(product._id);
      const nextTotalQty = (requestedQuantities.get(key) || 0) + item.quantity;
      requestedQuantities.set(key, nextTotalQty);

      if ((productInfo.stock ?? 0) < nextTotalQty) {
        throw new ApiError(
          400,
          `Sản phẩm "${product.name}" không đủ tồn kho (Tồn hiện tại: ${productInfo.stock ?? 0}, yêu cầu: ${nextTotalQty})`
        );
      }

      const salePrice =
        item.salePrice ??
        productInfo.salePrice ??
        product.currentSalePrice ??
        0;
      const subtotal = salePrice * item.quantity;

      listProduct.push({
        productId: product._id,
        productName: product.name,
        quantity: item.quantity,
        salePrice,
      });

      totalAmount += subtotal;
    }

    if (data.paymentMethod === "cash") {
      if (data.customerPaid != null && data.customerPaid < totalAmount) {
        throw new ApiError(400, "Customer paid is less than the receipt total");
      }
      const customerPaid =
        data.customerPaid != null && data.customerPaid >= totalAmount
          ? data.customerPaid
          : totalAmount;

      const reserved = await reserveReceiptStock(data.branchId, listProduct);
      let receipt;
      try {
        receipt = await Receipt.createReceipt({
          branchId: data.branchId,
          createdBy: user.userId,
          listProduct: reserved,
          totalCostOfGoodsSold: totalCost(reserved),
          totalAmount,
          customerPaid,
          paymentMethod: "cash",
          status: "completed",
        });
      } catch (error) {
        await restoreReceiptStock(data.branchId, reserved);
        throw error;
      }

      return populateReceipt(receipt._id);
    }

    if (data.paymentMethod === "transfer") {
      const { credentials, isConfigured } = await getBranchPayOSCredentials(
        data.branchId
      );

      if (!isConfigured) {
        throw new ApiError(400, "Chi nhánh chưa cấu hình PayOS.");
      }

      const orderCode = payosService.generateOrderCode();
      const baseUrl = process.env.CLIENT_URL || "http://localhost:3000";
      const paymentDescription = `HD${orderCode}`.slice(0, 25);

      const paymentResult = await payosService.createPaymentLink(
        {
          orderCode,
          amount: Math.round(totalAmount),
          description: paymentDescription,
          returnUrl: `${baseUrl}/trang-quan-ly/hoa-don`,
          cancelUrl: `${baseUrl}/trang-quan-ly/hoa-don`,
          expiredAt: new Date(Date.now() + 15 * 60 * 1000),
        },
        credentials
      );

      const receiptData = {
        branchId: data.branchId,
        createdBy: user.userId,
        listProduct,
        totalAmount,
        customerPaid: totalAmount, // Transfer: customerPaid = totalAmount
        paymentMethod: "transfer",
        status: "pending",
        paymentInfo: {
          orderCode,
          linkId: paymentResult.data?.paymentLinkId,
          qrCode: paymentResult.data?.qrCode,
          checkoutUrl: paymentResult.data?.checkoutUrl,
          accountNumber: paymentResult.data?.accountNumber,
          accountName: paymentResult.data?.accountName,
          bin: paymentResult.data?.bin,
          amount: Math.round(totalAmount),
          description: paymentDescription,
          status: "pending",
        },
      };

      const receipt = await Receipt.createReceipt(receiptData);
      return populateReceipt(receipt._id);
    }

    throw new ApiError(400, "Invalid payment method");
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new Error(error.message || error);
  }
};

const cancel = async (id, user) => {
  try {
    const receipt = await Receipt.findReceiptById(id);

    if (!["completed", "pending", "draft"].includes(receipt.status) || receipt.isError) {
      throw new ApiError(409, "Receipt cannot be cancelled in its current state");
    }

    const branchId = receipt.branchId._id || receipt.branchId;

    // Validate access
    if (user) {
      validateBranchAccess(user, branchId, "cancel receipt for");
    }

    const cancelled = await Receipt.findOneAndUpdate(
      { _id: id, status: receipt.status, isError: false },
      { $set: { status: "cancelled" } },
      { new: true }
    );
    if (!cancelled) throw new ApiError(409, "Receipt was already changed");

    if (receipt.status === "completed") {
      try {
        await restoreReceiptStock(branchId, cancelled.listProduct);
      } catch (error) {
        await Receipt.findByIdAndUpdate(id, { $set: { status: "stock_error" } });
        throw error;
      }
    }

    // Cancel PayOS link if transfer payment
    if (
      receipt.paymentMethod === "transfer" &&
      receipt.paymentInfo?.orderCode
    ) {
      try {
        const { credentials } = await getBranchPayOSCredentials(branchId);
        await cancelPayOSLinkSilently(
          receipt.paymentInfo.orderCode,
          "Receipt cancelled",
          credentials
        );
      } catch (e) {
        // Silent fail
      }
    }

    return cancelled;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new Error(error.message || error);
  }
};

const getAll = async (filter = {}, user = null) => {
  try {
    const secureFilter = user ? buildSecureFilter(user, filter) : filter;
    return await Receipt.findAllReceipts(secureFilter);
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const getAllPaginated = async (options = {}, user = null) => {
  try {
    if (user && user.role !== "admin" && user.branchId) {
      options.branchId = user.branchId;
    }
    return await Receipt.findAllReceiptsPaginated(options);
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const getById = async (id, user = null) => {
  try {
    if (!id || id.trim() === "") {
      throw new ApiError(400, "Receipt ID is required!");
    }
    const receipt = await Receipt.findReceiptById(id);

    if (user) {
      validateRecordAccess(user, receipt, "receipt");
    }

    return receipt;
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const getByCode = async (code, user = null) => {
  try {
    if (!code || code.trim() === "") {
      throw new ApiError(400, "Code is required!");
    }
    const receipt = await Receipt.findReceiptByCode(code);
    if (!receipt) {
      throw new ApiError(404, "Receipt not found");
    }

    if (user) {
      validateRecordAccess(user, receipt, "receipt");
    }

    return receipt;
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const getByBranch = async (branchId, filter = {}) => {
  try {
    if (!branchId || branchId.trim() === "") {
      throw new ApiError(400, "Branch ID is required!");
    }
    return await Receipt.findReceiptsByBranch(branchId, filter);
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const getByDateRange = async (startDate, endDate, branchId = null) => {
  try {
    return await Receipt.findReceiptsByDateRange(
      new Date(startDate),
      new Date(endDate),
      branchId
    );
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const getRevenue = async (period, branchId = null) => {
  try {
    const { startDate, endDate } = getDateRange(period);
    return await Receipt.getRevenueByDateRange(startDate, endDate, branchId);
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const getDailyRevenue = async (period, branchId = null) => {
  try {
    const { startDate, endDate } = getDateRange(period);
    return await Receipt.getDailyRevenue(startDate, endDate, branchId);
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const getTopProducts = async (period, branchId = null, limit = 10) => {
  try {
    const { startDate, endDate } = getDateRange(period);
    return await Receipt.getTopSellingProducts(
      startDate,
      endDate,
      branchId,
      limit
    );
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const getRevenueByPaymentMethod = async (period, branchId = null) => {
  try {
    const { startDate, endDate } = getDateRange(period);
    return await Receipt.getRevenueByPaymentMethod(
      startDate,
      endDate,
      branchId
    );
  } catch (error) {
    throw new Error(error.message || error);
  }
};

// ============================================================================
// WEBHOOK & PAYMENT FUNCTIONS
// ============================================================================

/**
 * Handle PayOS webhook callback
 * Handles both draft and pending receipts
 * Uses atomic operations to prevent race conditions
 */
const handlePaymentWebhook = async (webhookData) => {
  try {
    const orderCode = webhookData.data?.orderCode;
    if (!orderCode) {
      return { success: true, message: "No orderCode" };
    }

    const receipt = await Receipt.findReceiptByOrderCode(orderCode);

    if (!receipt) {
      return { success: true };
    }

    const branchId = receipt.branchId._id || receipt.branchId;

    let branch;
    try {
      branch = await Branch.findBranchById(branchId);
    } catch (branchError) {
      console.error(`[Webhook] Branch not found for receipt ${receipt.code}`);
      return { success: true, message: "Branch not found" };
    }

    if (!branch) {
      return { success: true, message: "Branch not found" };
    }

    const branchCredentials = {
      PAYOS_CLIENT_ID: branch.PAYOS_CLIENT_ID,
      PAYOS_API_KEY: branch.PAYOS_API_KEY,
      PAYOS_CHECKSUM_KEY: branch.PAYOS_CHECKSUM_KEY,
    };

    // Verify webhook signature
    let verifiedData;
    try {
      verifiedData = await payosService.verifyPaymentWebhookData(
        webhookData,
        branchCredentials
      );
    } catch (verifyError) {
      return { success: true, message: "Verification failed" };
    }

    if (!verifiedData) {
      return { success: true, message: "Invalid signature" };
    }

    const code = webhookData.code;
    const success = webhookData.success;
    const payosStatus = webhookData.data?.status || verifiedData.status;
    const currentStatus = receipt.status;

    // Handle successful payment
    if (code === "00" && success) {
      try {
        const completed = await completePaidReceipt(receipt);
        return { success: true, message: completed ? "Payment confirmed" : "Already processed" };
      } catch (stockError) {
        console.error(`[Webhook] Paid receipt ${receipt.code} needs stock reconciliation`, stockError);
        return { success: true, message: "Paid; stock reconciliation required" };
      }
    }

    // Handle failure helper
    const handleFailure = async (paymentStatus) => {
      try {
        if (currentStatus === "draft") {
          await Receipt.findByIdAndDelete(receipt._id);
        } else if (currentStatus === "pending") {
          await Receipt.findByIdAndUpdate(receipt._id, {
            status: "cancelled",
            "paymentInfo.status": paymentStatus,
          });
        }
      } catch (failureError) {
        console.error(`[Webhook] Handle failure error`);
      }
    };

    if (payosStatus === "EXPIRED" || code === "expired") {
      await handleFailure("expired");
      return { success: true, message: "Payment expired" };
    }

    if (payosStatus === "CANCELLED" || code === "cancelled") {
      await handleFailure("cancelled");
      return { success: true, message: "Payment cancelled" };
    }

    await handleFailure("cancelled");
    return { success: true, message: "Payment failed" };
  } catch (error) {
    console.error("[Webhook] Error:", error.message);
    return { success: true, error: error.message };
  }
};

/**
 * Check payment status from PayOS
 * Uses atomic operations to prevent race conditions
 */
const checkPaymentStatus = async (orderCode) => {
  try {
    const receipt = await Receipt.findReceiptByOrderCode(orderCode);

    if (!receipt) {
      throw new ApiError(404, "Receipt not found");
    }

    const branchId = receipt.branchId._id || receipt.branchId;
    const branch = await Branch.findBranchById(branchId);

    const branchCredentials = {
      PAYOS_CLIENT_ID: branch.PAYOS_CLIENT_ID,
      PAYOS_API_KEY: branch.PAYOS_API_KEY,
      PAYOS_CHECKSUM_KEY: branch.PAYOS_CHECKSUM_KEY,
    };

    const paymentInfo = await payosService.getPaymentInfo(
      orderCode,
      branchCredentials
    );
    const currentStatus = receipt.status;

    // Handle PAID status - use atomic update
    if (
      paymentInfo.status === "PAID" &&
      receipt.paymentInfo?.status !== "paid"
    ) {
      await completePaidReceipt(receipt);
    }
    // Handle CANCELLED status
    else if (
      paymentInfo.status === "CANCELLED" &&
      currentStatus !== "cancelled"
    ) {
      await Receipt.findByIdAndUpdate(receipt._id, {
        status: "cancelled",
        "paymentInfo.status": "cancelled",
      });
    }
    // Handle EXPIRED status
    else if (paymentInfo.status === "EXPIRED") {
      if (currentStatus === "draft") {
        await Receipt.findByIdAndDelete(receipt._id);
      } else if (currentStatus === "pending") {
        await Receipt.findByIdAndUpdate(receipt._id, {
          status: "cancelled",
          "paymentInfo.status": "expired",
        });
      }
    }

    // Return fresh receipt data (or null if deleted)
    const updatedReceipt = await Receipt.findReceiptByOrderCode(orderCode);
    return {
      paymentStatus: paymentInfo.status,
      receipt: updatedReceipt,
    };
  } catch (error) {
    throw new Error(error.message || error);
  }
};

// ============================================================================
// UPDATE & ERROR FUNCTIONS
// ============================================================================

const update = async (id, data, user) => {
  const receipt = await Receipt.findReceiptById(id);
  if (!receipt) throw new ApiError(404, "Receipt not found");
  const branchId = receipt.branchId._id || receipt.branchId;
  validateBranchAccess(user, branchId, "update receipt for");
  if (receipt.status !== "completed" || receipt.isError) throw new ApiError(409, "Chỉ có thể sửa hóa đơn đã hoàn tất và chưa đánh dấu lỗi");
  if (!Array.isArray(data.listProduct) || !data.listProduct.length) throw new ApiError(400, "Danh sách sản phẩm không được rỗng");
  const items = [];
  for (const item of data.listProduct) {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0 || !Number.isFinite(item.salePrice) || item.salePrice < 0) throw new ApiError(400, "Số lượng hoặc giá bán không hợp lệ");
    const product = await Product.findProductById(item.productId);
    items.push({ productId: product._id, productName: product.name, quantity: item.quantity, salePrice: item.salePrice });
  }
  const claimed = await Receipt.findOneAndUpdate(
    { _id: id, status: "completed", isError: false },
    { $set: { status: "processing" } }, { new: true },
  );
  if (!claimed) throw new ApiError(409, "Receipt was already changed");
  let replacement;
  try {
    replacement = await BranchProduct.replaceReceiptItems(branchId, claimed.listProduct, items);
    return await Receipt.findByIdAndUpdate(id, { $set: {
      status: "completed", listProduct: replacement,
      totalAmount: items.reduce((sum, item) => sum + item.quantity * item.salePrice, 0),
      totalCostOfGoodsSold: totalCost(replacement),
    } }, { new: true, runValidators: true });
  } catch (error) {
    if (replacement) await BranchProduct.replaceReceiptItems(branchId, replacement, claimed.listProduct);
    await Receipt.findByIdAndUpdate(id, { $set: { status: "completed" } });
    throw error;
  }
};

const markAsError = async (receiptId, userId, user, errorReason = null) => {
  try {
    const receipt = await Receipt.findById(receiptId);
    if (!receipt) {
      throw new ApiError(404, "Không tìm thấy hóa đơn");
    }

    const branchId = receipt.branchId._id || receipt.branchId;
    validateBranchAccess(user, branchId, "mark error for");

    if (!["completed", "pending", "draft"].includes(receipt.status)) {
      throw new ApiError(409, "Không thể đánh dấu lỗi cho hóa đơn ở trạng thái hiện tại");
    }

    if (receipt.isError) {
      throw new ApiError(400, "Hóa đơn đã được đánh dấu lỗi trước đó");
    }

    const updated = await Receipt.findOneAndUpdate(
      { _id: receiptId, isError: false, status: receipt.status },
      { $set: {
        isError: true,
        markedErrorBy: userId,
        markedErrorAt: new Date(),
        errorReason: errorReason || null,
      } },
      { new: true }
    );
    if (!updated) throw new ApiError(409, "Receipt was already changed");

    if (receipt.status === "completed") {
      try {
        await restoreReceiptStock(branchId, updated.listProduct);
      } catch (error) {
        await Receipt.findByIdAndUpdate(receiptId, { $set: { status: "stock_error" } });
        throw error;
      }
    }

    const populatedReceipt = await Receipt.findById(receiptId)
      .populate("branchId", "branchName address")
      .populate("createdBy", "userName name")
      .populate("markedErrorBy", "userName name")
      .lean();

    return populatedReceipt;
  } catch (error) {
    throw error;
  }
};

/**
 * Get error receipts with pagination
 */
const getErrorReceipts = async (options, user) => {
  try {
    const {
      page = 1,
      limit = 20,
      search,
      branchId,
      sortBy = "markedErrorAt",
      sortOrder = "desc",
    } = options;

    const query = { isError: true };

    if (search && search.trim()) {
      query.code = { $regex: search, $options: "i" };
    }

    if (user.role === "staff" || user.role === "manager") {
      query.branchId = user.branchId;
    } else if (branchId) {
      query.branchId = branchId;
    }

    const total = await Receipt.countDocuments(query);
    const skip = (page - 1) * limit;

    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === "asc" ? 1 : -1;

    const data = await Receipt.find(query)
      .populate("branchId", "branchName address")
      .populate("createdBy", "userName name")
      .populate("markedErrorBy", "userName name")
      .sort(sortOptions)
      .skip(skip)
      .limit(limit)
      .lean();

    return {
      data,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  } catch (error) {
    throw new Error(error.message || error);
  }
};

/**
 * Get error receipt statistics
 */
const getErrorStats = async (branchId, user) => {
  try {
    const query = { isError: true };

    if (user.role === "staff" || user.role === "manager") {
      query.branchId = user.branchId;
    } else if (branchId) {
      query.branchId = branchId;
    }

    const totalResult = await Receipt.aggregate([
      { $match: query },
      {
        $group: {
          _id: null,
          totalErrorReceipts: { $sum: 1 },
          totalErrorAmount: { $sum: "$totalAmount" },
        },
      },
    ]);

    const totals = totalResult[0] || {
      totalErrorReceipts: 0,
      totalErrorAmount: 0,
    };

    let errorsByBranch = [];
    if (user.role === "admin") {
      errorsByBranch = await Receipt.aggregate([
        { $match: { isError: true } },
        {
          $group: {
            _id: "$branchId",
            count: { $sum: 1 },
            totalAmount: { $sum: "$totalAmount" },
          },
        },
        {
          $lookup: {
            from: "branches",
            localField: "_id",
            foreignField: "_id",
            as: "branch",
          },
        },
        { $unwind: "$branch" },
        {
          $project: {
            branchId: "$_id",
            branchName: "$branch.branchName",
            count: 1,
            totalAmount: 1,
          },
        },
        { $sort: { count: -1 } },
      ]);
    }

    const recentErrors = await Receipt.find(query)
      .select("code totalAmount markedErrorAt")
      .sort({ markedErrorAt: -1 })
      .limit(5)
      .lean();

    return { ...totals, errorsByBranch, recentErrors };
  } catch (error) {
    throw new Error(error.message || error);
  }
};

/**
 * Delete error receipt
 */
const deleteErrorReceipt = async (id, user) => {
  try {
    const receipt = await Receipt.findById(id);

    if (!receipt) {
      throw new ApiError(404, "Không tìm thấy hóa đơn");
    }

    if (!receipt.isError) {
      throw new ApiError(400, "Chỉ có thể xóa hóa đơn đã được đánh dấu lỗi");
    }

    const branchId = receipt.branchId._id || receipt.branchId;

    if (user.role === "manager") {
      if (!user.branchId || user.branchId.toString() !== branchId.toString()) {
        throw new ApiError(
          403,
          "Bạn không có quyền xóa hóa đơn lỗi của chi nhánh khác"
        );
      }
    }

    await Receipt.findByIdAndDelete(id);
    return { success: true };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new Error(error.message || error);
  }
};

/**
 * Delete a single receipt (Admin and Manager only)
 */
const deleteReceipt = async (id, user) => {
  try {
    const receipt = await Receipt.findById(id);

    if (!receipt) {
      throw new ApiError(404, "Không tìm thấy hóa đơn");
    }

    const branchId = receipt.branchId._id || receipt.branchId;

    // Validate access
    if (user.role === "manager") {
      if (!user.branchId || user.branchId.toString() !== branchId.toString()) {
        throw new ApiError(
          403,
          "Bạn không có quyền xóa hóa đơn của chi nhánh khác"
        );
      }
    } else if (user.role === "staff") {
      throw new ApiError(403, "Nhân viên không có quyền xóa hóa đơn");
    }

    await Receipt.findByIdAndDelete(id);
    return { success: true, message: "Xóa hóa đơn thành công" };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new Error(error.message || error);
  }
};

/**
 * Delete multiple receipts (Admin and Manager only)
 */
const deleteManyReceipts = async (ids, user) => {
  try {
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      throw new ApiError(400, "Danh sách ID không hợp lệ");
    }

    // Get all receipts to validate access
    const receipts = await Receipt.find({ _id: { $in: ids } });

    if (receipts.length === 0) {
      throw new ApiError(404, "Không tìm thấy hóa đơn nào");
    }

    // Validate access for each receipt
    if (user.role === "manager") {
      for (const receipt of receipts) {
        const branchId = receipt.branchId._id || receipt.branchId;
        if (
          !user.branchId ||
          user.branchId.toString() !== branchId.toString()
        ) {
          throw new ApiError(
            403,
            "Bạn không có quyền xóa hóa đơn của chi nhánh khác"
          );
        }
      }
    } else if (user.role === "staff") {
      throw new ApiError(403, "Nhân viên không có quyền xóa hóa đơn");
    }

    // Delete all receipts
    const result = await Receipt.deleteMany({ _id: { $in: ids } });

    return {
      success: true,
      message: `Đã xóa ${result.deletedCount} hóa đơn`,
      deletedCount: result.deletedCount,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new Error(error.message || error);
  }
};

/**
 * Delete receipts by month (Admin and Manager only)
 */
const deleteReceiptsByMonth = async (month, year, branchId, user) => {
  try {
    // Validate month (1-12)
    if (!month || month < 1 || month > 12) {
      throw new ApiError(400, "Tháng không hợp lệ (1-12)");
    }

    // Validate year
    if (!year || year < 2000 || year > 2100) {
      throw new ApiError(400, "Năm không hợp lệ");
    }

    // Calculate date range for the month
    const startDate = new Date(year, month - 1, 1); // First day of month
    const endDate = new Date(year, month, 0, 23, 59, 59, 999); // Last day of month

    const query = {
      createdAt: { $gte: startDate, $lte: endDate },
      status: { $ne: "draft" }, // Don't delete drafts
    };

    // Apply branch filter based on user role
    if (user.role === "manager") {
      if (!user.branchId) {
        throw new ApiError(403, "Không tìm thấy chi nhánh của bạn");
      }
      query.branchId = user.branchId;
    } else if (user.role === "admin" && branchId) {
      query.branchId = branchId;
    } else if (user.role === "staff") {
      throw new ApiError(403, "Nhân viên không có quyền xóa hóa đơn");
    }

    // Count receipts to be deleted
    const count = await Receipt.countDocuments(query);

    if (count === 0) {
      return {
        success: true,
        message: "Không có hóa đơn nào trong tháng này",
        deletedCount: 0,
      };
    }

    // Delete receipts
    const result = await Receipt.deleteMany(query);

    return {
      success: true,
      message: `Đã xóa ${result.deletedCount} hóa đơn của tháng ${month}/${year}`,
      deletedCount: result.deletedCount,
      month,
      year,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new Error(error.message || error);
  }
};

// ============================================================================
// EXPORTS
// ============================================================================

export const receiptService = {
  // Stats
  getStats,

  // QR Preview (new flow)
  createQRPreview,
  cancelQRPreview,
  getQRPreview,
  confirmQRPreview,
  updateQRPreview,

  // CRUD
  create,
  cancel,
  update,
  getAll,
  getAllPaginated,
  getById,
  getByCode,
  getByBranch,
  getByDateRange,

  // Revenue
  getRevenue,
  getDailyRevenue,
  getTopProducts,
  getRevenueByPaymentMethod,

  // Payment
  handlePaymentWebhook,
  checkPaymentStatus,

  // Error receipts
  markAsError,
  getErrorReceipts,
  getErrorStats,
  deleteErrorReceipt,

  // Delete operations
  deleteReceipt,
  deleteManyReceipts,
  deleteReceiptsByMonth,
};
