import { StatusCodes } from "http-status-codes";
import { importService } from "../services/importService.js";
import ApiError from "../utils/apiError.js";

/**
 * Preview Excel data before importing
 */
const preview = async (req, res, next) => {
  try {
    if (!req.file) {
      throw new ApiError(400, "Vui lòng tải lên file Excel");
    }

    const result = await importService.previewExcelData(req.file.buffer);
    
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Preview dữ liệu thành công",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Import products from Excel file
 */
const importProducts = async (req, res, next) => {
  try {
    if (!req.file) {
      throw new ApiError(400, "Vui lòng tải lên file Excel");
    }

    const result = await importService.importProducts(req.file.buffer);
    
    // Prepare detailed response
    const response = {
      success: true,
      message: `Import hoàn tất: ${result.created} tạo mới, ${result.updated} cập nhật`,
      data: {
        summary: {
          total: result.total,
          parsed: result.parsed,
          created: result.created,
          updated: result.updated,
          skipped: result.skipped,
          failed: result.failed,
        },
        errors: result.errors.slice(0, 50), // Limit to first 50 errors
        hasMoreErrors: result.errors.length > 50,
        totalErrors: result.errors.length,
      },
    };

    // Add warning if there are errors
    if (result.errors.length > 0) {
      response.warning = `Có ${result.errors.length} sản phẩm không thể import. Xem chi tiết trong data.errors`;
    }

    // Add info about missing row
    if (result.total > result.parsed) {
      response.info = `${result.total - result.parsed} dòng bị bỏ qua do validation lỗi`;
    }
    
    res.status(StatusCodes.OK).json(response);
  } catch (error) {
    next(error);
  }
};

/**
 * Import Receipt from Excel file
 */
import { importReceiptService } from "../services/importReceiptService.js";

const importReceipt = async (req, res, next) => {
  try {
    if (!req.file) {
      throw new ApiError(400, "Vui lòng tải lên file Excel");
    }

    const userId = req.user.userId || req.user._id;
    let branchId;

    // Determine branchId based on role
    if (req.user.role === "admin") {
      branchId = req.body.branchId;
      if (!branchId) {
        throw new ApiError(400, "Admin cần chọn chi nhánh để tạo phiếu nhập");
      }
    } else {
      // For branch users, use their assigned branch
      // Assuming middleware or previous logic populates user's branchId
      // Or we can fetch it from user model if not in token
      // Here assuming req.user.branchId exists as per typical jwt payload
      branchId = req.user.branch_id || req.user.branchId;
      if (req.body.branchId && String(req.body.branchId) !== String(branchId)) {
        throw new ApiError(403, "Bạn chỉ được nhập hàng vào chi nhánh được phân công");
      } 
      
      if (!branchId) {
        throw new ApiError(403, "Tài khoản của bạn chưa được gán vào chi nhánh nào");
      }
    }

    const result = await importReceiptService.importReceiptFromExcel(
      req.file.buffer, 
      branchId, 
      userId
    );

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Tạo phiếu nhập từ Excel thành công",
      data: result
    });

  } catch (error) {
    next(error);
  }
};

export const importController = {
  preview,
  importProducts,
  importReceipt,
};
