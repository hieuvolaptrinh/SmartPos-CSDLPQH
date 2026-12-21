import express from "express";
import Joi from "joi";
import rateLimit from "express-rate-limit";
import { authMiddleware, authorize } from "../../middlewares/authMiddleware.js";
import { assistantService } from "../../services/assistantService.js";
import ApiError from "../../utils/apiError.js";

export const assistantRouter = express.Router();
assistantRouter.use(authMiddleware, authorize("admin", "manager"));

// Every question and every sync spends quota on the shared AI key, so both are capped per user.
const limit = (max, message) => rateLimit({
  windowMs: 60_000, max, keyGenerator: (req) => req.user.userId,
  standardHeaders: false, legacyHeaders: false,
  message: { success: false, statusCode: 429, message },
});

const question = Joi.object({
  message: Joi.string().trim().min(1).max(1000).required(),
  // Earlier answers can be long; they are shortened, never a reason to reject the question.
  history: Joi.array().default([]).items(Joi.object({
    role: Joi.string().valid("user", "assistant").required(),
    content: Joi.string().trim().min(1).max(4000).truncate().required(),
  })),
}).required();

assistantRouter.get("/status", async (req, res) => {
  res.json({ success: true, data: await assistantService.status(req.user) });
});

// Returns at once; the widget follows the sync through GET /status.
assistantRouter.post("/sync", limit(6, "Bạn đồng bộ quá nhiều lần. Vui lòng thử lại sau một phút."), async (req, res) => {
  const started = assistantService.startSync();
  res.status(202).json({
    success: true,
    message: started ? "Đã bắt đầu đồng bộ dữ liệu" : "Đang đồng bộ dữ liệu",
    data: await assistantService.status(req.user),
  });
});

assistantRouter.post("/chat", limit(20, "Bạn hỏi quá nhanh. Vui lòng thử lại sau một phút."), async (req, res) => {
  const { value, error } = question.validate(req.body);
  if (value?.history) value.history = value.history.slice(-20);
  if (error) throw new ApiError(400, "Câu hỏi không hợp lệ. Vui lòng nhập từ 1 đến 1000 ký tự.");
  res.json({ success: true, data: await assistantService.chat(value.message, value.history, req.user) });
});
