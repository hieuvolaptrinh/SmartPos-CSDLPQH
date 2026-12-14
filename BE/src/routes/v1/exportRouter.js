import express from "express";
import { exportController } from "../../controllers/exportController.js";
import { authMiddleware, authorize } from "../../middlewares/authMiddleware.js";
import { checkBranchAccess } from "../../middlewares/branchMiddleware.js";

const router = express.Router();

// All routes require authentication
router.use(authMiddleware);

// Export products to Excel (Admin & Manager only)
router.get("/products", authorize("admin", "manager"), exportController.exportProducts);

// Download import template (Admin & Manager only)
router.get("/template", authorize("admin", "manager"), exportController.downloadTemplate);

// Export products by category (Admin & Manager only)
router.get("/products/by-category", authorize("admin", "manager"), exportController.exportByCategory);

// Export aggregated stock (admin only)
router.get("/stock/aggregated", authorize("admin"), exportController.exportAggregatedStock);

// Export stock by specific branch (branch scoped)
router.get("/stock/branch/:branchId", authorize("admin", "manager"), checkBranchAccess, exportController.exportStockByBranch);

export const exportRouter = router;
