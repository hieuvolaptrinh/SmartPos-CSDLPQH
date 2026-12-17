import { injectUserBranch } from "../../middlewares/branchMiddleware.js";
import express from "express";
import { importController } from "../../controllers/importController.js";
import { uploadMiddleware } from "../../middlewares/uploadMiddleware.js";
import { authMiddleware, authorize } from "../../middlewares/authMiddleware.js";

const router = express.Router();

// All routes require authentication
router.use(authMiddleware);

// Preview Excel data (Admin & Manager)
router.post("/preview", authorize("admin"), uploadMiddleware.single("file"), importController.preview);

// Import global catalog products from Excel (Admin only)
router.post("/products", authorize("admin"), uploadMiddleware.single("file"), importController.importProducts);

// Import receipt from Excel (Admin & Manager)
router.post("/receipt/preview", authorize("admin", "manager"), uploadMiddleware.single("file"), injectUserBranch(), importController.previewReceipt);
router.post("/receipt", authorize("admin", "manager"), uploadMiddleware.single("file"), injectUserBranch(), importController.importReceipt);

export const importRouter = router;
