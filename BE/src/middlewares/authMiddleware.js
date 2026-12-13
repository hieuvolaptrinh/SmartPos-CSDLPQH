import jwt from "jsonwebtoken";
import ApiError from "../utils/apiError.js";
import { jwtConfig } from "../config/jwt.js";
import { User } from "../models/userModel.js";
import { Branch } from "../models/branchModel.js";

export const authMiddleware = async (req, res, next) => {
  let token;

  // 1. Check Authorization header
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer")) {
    token = authHeader.split(" ")[1];
  }

  // 2. Check cookie if no header
  if (!token && req.cookies && req.cookies.access_token) {
    token = req.cookies.access_token;
  }

  if (!token) {
    return next(new ApiError(401, "Vui lòng đăng nhập để tiếp tục"));
  }

  try {
    const decoded = jwt.verify(token, jwtConfig.JWT_SECRET);

    // Re-validate live user state from DB so locked/deleted/demoted/reassigned users take effect immediately
    const user = await User.findById(decoded.userId)
      .select("userName email role branchId status")
      .lean();

    if (!user) {
      return next(new ApiError(401, "Tài khoản không tồn tại hoặc đã bị xóa"));
    }

    if (user.status === "inactive") {
      return next(
        new ApiError(403, "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.")
      );
    }

    if (user.role !== "admin") {
      if (!user.branchId) {
        return next(
          new ApiError(403, "Tài khoản của bạn chưa được phân công chi nhánh.")
        );
      }

      const activeBranch = await Branch.exists({
        _id: user.branchId,
        isDeleted: { $ne: true },
      });
      if (!activeBranch) {
        return next(
          new ApiError(403, "Chi nhánh của bạn đã ngưng hoạt động.")
        );
      }
    }

    req.user = {
      userId: user._id.toString(),
      userName: user.userName,
      email: user.email,
      role: user.role,
      branchId: user.branchId ? user.branchId.toString() : null,
    };
    next();
  } catch (error) {
    if (error instanceof ApiError) {
      return next(error);
    }
    return next(new ApiError(401, "Phiên đăng nhập không hợp lệ hoặc đã hết hạn"));
  }
};

export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new ApiError(403, "Bạn không có quyền thực hiện thao tác này"));
    }
    next();
  };
};
