import rateLimit from "express-rate-limit";

// Helper tạo rate limiter đơn giản
const createLimiter = (windowMs, max, message) => {
  return rateLimit({
    windowMs,
    max,
    message: {
      success: false,
      message,
      error: message,
      retryAfter: Math.ceil(windowMs / 1000 / 60) + " phút",
    },
    standardHeaders: false,
    legacyHeaders: false,
  });
};

// Login - 15 lần trong 5 phút
export const loginLimiter = createLimiter(
  5 * 60 * 1000,
  15,
  "Quá nhiều lần đăng nhập thất bại, vui lòng thử lại sau ít phút"
);

// Refresh token - 20 lần trong 10 phút
export const refreshLimiter = createLimiter(
  10 * 60 * 1000,
  20,
  "Quá nhiều yêu cầu làm mới phiên, vui lòng thử lại sau"
);

// Register / create user - 30 lần trong 1 giờ (đủ cho admin/manager tạo nhiều nhân viên)
export const registerLimiter = createLimiter(
  60 * 60 * 1000,
  30,
  "Quá nhiều yêu cầu tạo tài khoản, vui lòng thử lại sau"
);

// General auth - 100 lần trong 1 phút
export const authLimiter = createLimiter(
  1 * 60 * 1000,
  100,
  "Quá nhiều yêu cầu xác thực, vui lòng thử lại sau"
);
