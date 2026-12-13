import Joi from "joi";
import ApiError from "../utils/apiError.js";
import { StatusCodes } from "http-status-codes";

const loginCondition = Joi.object({
  userName: Joi.string().required().min(3).max(15).trim().strict(),
  password: Joi.string().required().min(6).max(25).trim().strict(),
});
const login = async (req, res, next) => {
  try {
    await loginCondition.validateAsync(req.body, { abortEarly: true });
    next();
  } catch (error) {
    const errorMessage =
      error.details?.map((detail) => detail.message).join(", ") ||
      error.message;
    return next(new ApiError(StatusCodes.BAD_REQUEST, errorMessage));
  }
};
const changePasswordCondition = Joi.object({
  currentPassword: Joi.string().required().min(1).max(50).trim(),
  newPassword: Joi.string()
    .required()
    .min(6)
    .max(25)
    .trim()
    .pattern(/^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d!@#$%^&*()_+\-=]{6,25}$/)
    .messages({
      "string.pattern.base":
        "Mật khẩu mới phải dài 6–25 ký tự, gồm ít nhất 1 chữ cái và 1 số, không chứa khoảng trắng",
      "string.min": "Mật khẩu mới phải có ít nhất 6 ký tự",
      "string.max": "Mật khẩu mới tối đa 25 ký tự",
    }),
});

const changePassword = async (req, res, next) => {
  try {
    req.body = await changePasswordCondition.validateAsync(req.body, {
      abortEarly: false,
    });
    next();
  } catch (error) {
    const errorMessage =
      error.details?.map((detail) => detail.message).join(", ") ||
      error.message;
    return next(new ApiError(StatusCodes.BAD_REQUEST, errorMessage));
  }
};

export const authValidation = {
  login,
  changePassword,
};
