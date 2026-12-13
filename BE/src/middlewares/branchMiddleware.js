import ApiError from "../utils/apiError.js";


export const checkBranchAccess = (req, res, next) => {
  try {
    const { role, branchId: userBranchId } = req.user;
    // Check params, body, query for branchId
    const requestedBranchId =
      req.params.branchId ||
      (req.body && req.body.branchId) ||
      req.query.branchId;

    // Admin can access all branches
    if (role === "admin") {
      return next();
    }

    // Manager and Staff must have a branch
    if (!userBranchId) {
      return next(new ApiError(403, "Tài khoản chưa được phân công chi nhánh"));
    }

    // If no branch specified in request, allow (will use user's branch from injection)
    if (!requestedBranchId) {
      return next();
    }

    // Validate all explicitly provided branchId sources to prevent short-circuit bypass
    const providedBranchIds = [
      req.params.branchId,
      req.body && req.body.branchId,
      req.query.branchId,
    ].filter(Boolean);

    for (const branchId of providedBranchIds) {
      if (userBranchId.toString() !== branchId.toString()) {
        return next(
          new ApiError(403, "Bạn không có quyền truy cập chi nhánh này")
        );
      }
    }

    next();
  } catch (error) {
    next(error);
  }
};


export const injectUserBranch = (options = {}) => {
  const { requireBranchForWrite = true } = options;
  
  return (req, res, next) => {
    try {
      const { role, branchId: userBranchId } = req.user;
      const method = req.method.toUpperCase();
      const isWriteOperation = ["POST", "PUT", "PATCH"].includes(method);

      // Admin: Không inject
      if (role === "admin") {
        if (requireBranchForWrite && isWriteOperation && !req.body?.branchId) {
          return next(
            new ApiError(400, "Vui lòng chọn chi nhánh cho thao tác này")
          );
        }
        // GET: Admin có thể xem tất cả hoặc filter theo branchId
        return next();
      }

      // Manager and Staff: Kiểm tra user có branchId không
      if (!userBranchId) {
        return next(
          new ApiError(403, "Tài khoản chưa được phân công chi nhánh")
        );
      }

      // Inject vào body (cho POST/PUT/PATCH) - ensure req.body exists
      if (isWriteOperation && req.body && !req.body.branchId) {
        req.body.branchId = userBranchId;
      }
      
      // Inject vào query (cho GET)
      if (!req.query.branchId) {
        req.query.branchId = userBranchId;
      }

      // Kiểm tra TẤT CẢ nguồn branchId được truyền lên (params, body, query) để tránh bypass bằng short-circuit
      const explicitBranchIds = [
        req.params.branchId,
        req.body && req.body.branchId,
        req.query.branchId,
      ].filter(Boolean);

      for (const explicitBranchId of explicitBranchIds) {
        if (explicitBranchId.toString() !== userBranchId.toString()) {
          return next(
            new ApiError(403, "Bạn chỉ có quyền truy cập dữ liệu của chi nhánh mình")
          );
        }
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

// Backward compatible version (no options) - use as middleware directly
export const injectUserBranchSimple = (req, res, next) => {
  return injectUserBranch()(req, res, next);
};

export const validateRecordBranchAccess = (getRecordBranchId) => {
  return async (req, res, next) => {
    try {
      const { role, branchId: userBranchId } = req.user;

      // Admin can access all records
      if (role === "admin") {
        return next();
      }

      // Manager and Staff must have a branch
      if (!userBranchId) {
        return next(new ApiError(403, "Tài khoản chưa được phân công chi nhánh"));
      }

      // Get the record's branchId
      const recordBranchId = await getRecordBranchId(req);
      
      if (!recordBranchId) {
        // Record not found or no branchId - let the controller handle 404
        return next();
      }

      // Compare branchIds
      const recordBranchIdStr = recordBranchId._id 
        ? recordBranchId._id.toString() 
        : recordBranchId.toString();
        
      if (recordBranchIdStr !== userBranchId.toString()) {
        return next(new ApiError(403, "Bạn không có quyền truy cập dữ liệu này"));
      }

      next();
    } catch (error) {
      // If record not found, let controller handle it
      if (error.message?.includes("not found") || error.message?.includes("Không tìm thấy")) {
        return next();
      }
      next(error);
    }
  };
};
