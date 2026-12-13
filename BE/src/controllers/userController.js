import { StatusCodes } from "http-status-codes";
import { userService } from "../services/userService.js";
import ApiError from "../utils/apiError.js";

const createdNew = async (req, res, next) => {
  try {
    const createdUser = await userService.createdNew(req.body, req.user);
    res.status(StatusCodes.CREATED).json({
      success: true,
      message: "Tạo tài khoản thành công!",
      data: createdUser,
    });
  } catch (error) {
    next(error);
  }
};

const detailUser = async (req, res, next) => {
  try {
    const user = await userService.getUserById(req.params.id, req.user);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy thông tin tài khoản thành công",
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

const searchUser = async (req, res, next) => {
  try {
    const users = await userService.getUserByName(req.query.name, req.user);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy thông tin tài khoản thành công",
      results: users.length,
      data: users,
    });
  } catch (error) {
    next(error);
  }
};

const getAllUser = async (req, res, next) => {
  try {
    const { search, role, status, branchId, page, limit } = req.query;
    
    // Nếu có params phân trang thì dùng paginated
    if (page || limit || search) {
      const options = {
        search,
        role,
        status,
        branchId,
        page: parseInt(page) || 1,
        limit: parseInt(limit) || 20,
      };
      const result = await userService.getAllUserPaginated(options, req.user);
      return res.status(StatusCodes.OK).json({
        success: true,
        message: "Lấy danh sách tài khoản thành công",
        data: result.data,
        pagination: result.pagination,
      });
    }
    
    // Fallback: lấy tất cả (cho các API cũ)
    const users = await userService.getAllUser(req.user);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy danh sách tài khoản thành công",
      result: users.length,
      data: users,
    });
  } catch (error) {
    next(error);
  }
};

const getStats = async (req, res, next) => {
  try {
    const stats = await userService.getStats(req.user);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy thống kê tài khoản thành công",
      data: stats,
    });
  } catch (error) {
    next(error);
  }
};

const updateUser = async (req, res, next) => {
  try {
    // Truyền currentUser để check quyền trong service
    const updatedUser = await userService.updateUser(req.params.id, req.body, req.user);
    return res.status(StatusCodes.OK).json({
      success: true,
      message: "Cập nhật người dùng thành công!",
      data: updatedUser,
    });
  } catch (error) {
    return next(error);
  }
};

const deleteUser = async (req, res, next) => {
  try {
    // Không cho phép xóa user admin
    const userToDelete = await userService.getUserById(req.params.id, req.user);
    if (
      userToDelete &&
      userToDelete.role === "admin" &&
      userToDelete.userName === "admin"
    ) {
      return next(
        new ApiError(StatusCodes.FORBIDDEN, "Không thể xóa tài khoản admin")
      );
    }

    await userService.deleteUser(req.params.id, req.user);
    return res.status(StatusCodes.OK).json({
      success: true,
      message: "Xóa người dùng thành công!",
    });
  } catch (error) {
    return next(error);
  }
};

const toggleUserStatus = async (req, res, next) => {
  try {
    const userId = req.params.id;
    const result = await userService.toggleUserStatus(userId, req.user);

    const statusText = result.status === "active" ? "mở khóa" : "khóa";
    res.status(StatusCodes.OK).json({
      success: true,
      message: `Đã ${statusText} người dùng thành công!`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const bulkToggleStatus = async (req, res, next) => {
  try {
    const { ids, status } = req.body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return next(
        new ApiError(StatusCodes.BAD_REQUEST, "Danh sách ID không hợp lệ")
      );
    }

    if (!status || !["active", "inactive"].includes(status)) {
      return next(
        new ApiError(StatusCodes.BAD_REQUEST, "Trạng thái không hợp lệ")
      );
    }

    const result = await userService.bulkToggleStatus(ids, status, req.user);
    const statusText = status === "active" ? "mở khóa" : "khóa";

    return res.status(StatusCodes.OK).json({
      success: true,
      message: `Đã ${statusText} ${result.modifiedCount} người dùng thành công!`,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

export const userController = {
  createdNew,
  detailUser,
  searchUser,
  getAllUser,
  getStats,
  updateUser,
  deleteUser,
  toggleUserStatus,
  bulkToggleStatus,
};
