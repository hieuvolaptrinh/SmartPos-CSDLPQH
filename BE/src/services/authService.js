import { jwtConfig } from "../config/jwt.js";
import { User } from "../models/userModel.js";
import { Branch } from "../models/branchModel.js";
import jwt from "jsonwebtoken";
import ApiError from "../utils/apiError.js";
import { StatusCodes } from "http-status-codes";

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const login = async (reqBody) => {
  try {
    const { userName, password } = reqBody;
    const escapedUserName = escapeRegex(userName.trim());
    
    // Tìm user theo userName (case-insensitive, escaped regex)
    const user = await User.findOne({
      userName: { $regex: new RegExp(`^${escapedUserName}$`, "i") },
    }).select("+password");
    
    if (!user) {
      throw new ApiError(
        StatusCodes.UNAUTHORIZED,
        "Tài khoản hoặc mật khẩu không chính xác"
      );
    }

    // So sánh password
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      throw new ApiError(
        StatusCodes.UNAUTHORIZED,
        "Tài khoản hoặc mật khẩu không chính xác"
      );
    }

    // Check if account is active
    if (user.status === "inactive") {
      throw new ApiError(
        StatusCodes.FORBIDDEN,
        "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên để được hỗ trợ."
      );
    }

    // Check if manager/staff has branch assigned and branch is active (admin doesn't need branch)
    if (user.role !== "admin") {
      if (!user.branchId) {
        throw new ApiError(
          StatusCodes.FORBIDDEN,
          "Tài khoản của bạn chưa được phân công chi nhánh. Vui lòng liên hệ quản trị viên để được cấp quyền truy cập."
        );
      }

      const activeBranch = await Branch.exists({
        _id: user.branchId,
        isDeleted: { $ne: true },
      });
      if (!activeBranch) {
        throw new ApiError(
          StatusCodes.FORBIDDEN,
          "Chi nhánh của bạn đã ngưng hoạt động. Vui lòng liên hệ quản trị viên."
        );
      }
    }

    // Tạo JWT Token
    const payload = {
      userId: user._id,
      userName: user.userName,
      email: user.email,
      role: user.role,
      branchId: user.branchId,
    };
    const access_token = jwtConfig.generateAccessToken(payload);

    // Return clean user data without sensitive fields
    const userData = {
      _id: user._id,
      userName: user.userName,
      name: user.name,
      role: user.role,
      branchId: user.branchId,
      status: user.status,
    };

    return {
      user: userData,
      access_token,
    };
  } catch (error) {
    // Re-throw ApiError as-is, wrap others
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      StatusCodes.INTERNAL_SERVER_ERROR,
      error.message || "Lỗi xử lý đăng nhập"
    );
  }
};

const logout = async (userId) => {
  try {
    return { message: "Đăng xuất thành công" };
  } catch (error) {
    throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, "Lỗi đăng xuất");
  }
};

const getMe = async (userId) => {
  try {
    const user = await User.findById(userId).select("-password -__v");
    if (!user) {
      throw new ApiError(StatusCodes.UNAUTHORIZED, "Không tìm thấy tài khoản");
    }
    
    // Also check status when getting current user (for session validation)
    if (user.status === "inactive") {
      throw new ApiError(
        StatusCodes.FORBIDDEN,
        "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên."
      );
    }
    
    return user;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, "Lỗi tải thông tin tài khoản");
  }
};

const changePassword = async (userId, { currentPassword, newPassword }) => {
  try {
    const user = await User.findById(userId).select("+password");
    if (!user) {
      throw new ApiError(StatusCodes.NOT_FOUND, "Không tìm thấy tài khoản");
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      throw new ApiError(StatusCodes.BAD_REQUEST, "Mật khẩu hiện tại không chính xác");
    }

    if (currentPassword === newPassword) {
      throw new ApiError(StatusCodes.BAD_REQUEST, "Mật khẩu mới phải khác mật khẩu hiện tại");
    }

    user.password = newPassword;
    await user.save();

    return { message: "Đổi mật khẩu thành công" };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      StatusCodes.INTERNAL_SERVER_ERROR,
      error.message || "Lỗi đổi mật khẩu"
    );
  }
};

export const authService = {
  login,
  logout,
  getMe,
  changePassword,
};
