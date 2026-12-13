import express from "express";
import { uploadController } from "../../controllers/uploadController.js";
import { uploadMiddleware } from "../../middlewares/uploadMiddleware.js";
import { authMiddleware, authorize } from "../../middlewares/authMiddleware.js";

const Router = express.Router();

// Only authenticated admin/manager can upload product images
Router.use(authMiddleware);

Router.post(
  "/image",
  authorize("admin", "manager"),
  uploadMiddleware.single("image"),
  uploadController.uploadImage
);

export const uploadRouter = Router;
