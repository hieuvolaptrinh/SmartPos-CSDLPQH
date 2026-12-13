import express from "express";
import { branchProductController } from "../../controllers/branchProductController.js";
import { authMiddleware, authorize } from "../../middlewares/authMiddleware.js";
import {
  injectUserBranch,
  checkBranchAccess,
} from "../../middlewares/branchMiddleware.js";

const Router = express.Router();

Router.use(authMiddleware);
Router.use(injectUserBranch());

// Get stock info - cần check branch access cho routes có :branchId
Router.get(
  "/branch/:branchId",
  checkBranchAccess,
  branchProductController.getByBranch,
);
Router.get(
  "/branch/:branchId/barcode/:barcode",
  checkBranchAccess,
  branchProductController.getByBarcode,
);
// Get stock info (Admin, Manager & Staff - filtered to own branch by injectUserBranch)
Router.get(
  "/stats",
  authorize("admin", "manager", "staff"),
  branchProductController.getStats,
);
// Get stock adjustment / stocktake audit history (Admin & Manager only)
Router.get(
  "/adjustments",
  authorize("admin", "manager"),
  branchProductController.getAdjustments,
);
// Get stock movements ledger (Sổ kho - Admin & Manager only)
Router.get(
  "/movements",
  authorize("admin", "manager"),
  branchProductController.getMovements,
);
// Get branch price change history (Lịch sử giá - Admin & Manager only)
Router.get(
  "/price-history",
  authorize("admin", "manager"),
  branchProductController.getPriceHistory,
);

// Get aggregated stock by product (admin only - for "All branches" view)
Router.get(
  "/aggregated",
  authorize("admin"),
  branchProductController.getAggregatedByProduct,
);
Router.get("/product/:productId", branchProductController.getByProduct);
Router.get(
  "/branch/:branchId/product/:productId",
  checkBranchAccess,
  branchProductController.getStock,
);
Router.get(
  "/branch/:branchId/low-stock",
  checkBranchAccess,
  branchProductController.getLowStock,
);
Router.get(
  "/branch/:branchId/product/:productId/check",
  checkBranchAccess,
  branchProductController.checkAvailability,
);

// Admin & Manager - Update min stock
Router.patch(
  "/branch/:branchId/product/:productId/min-stock",
  authorize("admin", "manager"),
  checkBranchAccess,
  branchProductController.setMinStock,
);

// Get all stock (Admin & Manager only)
Router.get(
  "/",
  authorize("admin", "manager"),
  branchProductController.getAll,
);

// Create/initialize stock report (Admin & Manager)
Router.post("/", authorize("admin", "manager"), branchProductController.create);

// Create product with stock (Admin only - global product creation)
Router.post(
  "/with-product",
  authorize("admin"),
  branchProductController.createProductWithStock,
);

// Update stock / stocktake adjustment (Admin & Manager)
Router.put(
  "/:id",
  authorize("admin", "manager"),
  branchProductController.update,
);

// Update note (Admin & Manager)
Router.patch(
  "/:id/note",
  authorize("admin", "manager"),
  branchProductController.updateNote,
);

// Update sale price (Admin & Manager - sets branch selling price & records price history)
Router.patch(
  "/:id/sale-price",
  authorize("admin", "manager"),
  branchProductController.updateSalePrice,
);

// Update min stock (Admin & Manager)
Router.patch(
  "/:id/min-stock",
  authorize("admin", "manager"),
  branchProductController.updateMinStock,
);

// Update status (Admin & Manager)
Router.patch(
  "/:id/status",
  authorize("admin", "manager"),
  branchProductController.updateStatus,
);

// Delete stock (Admin)
Router.delete("/:id", authorize("admin"), branchProductController.remove);

export const stockRouter = Router;
