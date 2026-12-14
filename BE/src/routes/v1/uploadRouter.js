import express from "express";
import { uploadController } from "../../controllers/uploadController.js";
import { uploadMiddleware } from "../../middlewares/uploadMiddleware.js";
import { authMiddleware, authorize } from "../../middlewares/authMiddleware.js";

const Router = express.Router();

// Only Admin can upload product catalog images
Router.use(authMiddleware);

Router.post(
  "/image",
  authorize("admin"),
  uploadMiddleware.single("image"),
  uploadController.uploadImage
);

export const uploadRouter = Router;
