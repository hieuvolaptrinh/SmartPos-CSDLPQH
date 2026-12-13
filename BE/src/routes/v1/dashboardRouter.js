import express from "express";
import { dashboardController } from "../../controllers/dashboardController.js";
import { authMiddleware, authorize } from "../../middlewares/authMiddleware.js";
import { injectUserBranch, checkBranchAccess } from "../../middlewares/branchMiddleware.js";

const Router = express.Router();

Router.use(authMiddleware);
Router.use(injectUserBranch()); // Automatically inject/validate branchId based on role

// Routes accessible by Admin, Manager, and Staff (Manager/Staff scoped to their branch)
Router.get(
  "/summary",
  authorize("admin", "manager"),
  dashboardController.getSummary
);

Router.get(
  "/daily-stats",
  authorize("admin", "manager"),
  dashboardController.getDailyStats
);

Router.get(
  "/top-products",
  authorize("admin", "manager"),
  dashboardController.getTopProducts
);

Router.get(
  "/least-selling-products",
  authorize("admin", "manager"),
  dashboardController.getLeastSellingProducts
);

Router.get(
  "/sales-by-category",
  authorize("admin", "manager"),
  dashboardController.getSalesByCategory
);

Router.get(
  "/payment-stats",
  authorize("admin", "manager"),
  dashboardController.getPaymentStats
);

Router.get(
  "/low-stock",
  authorize("admin", "manager"),
  dashboardController.getLowStockAlert
);

Router.get(
  "/low-stock/:branchId",
  authorize("admin", "manager"),
  checkBranchAccess, // Manager/Staff can only access their own branch
  dashboardController.getLowStockAlert
);

Router.get(
  "/full",
  authorize("admin", "manager"),
  dashboardController.getFullDashboard
);

Router.get(
  "/",
  authorize("admin", "manager"),
  dashboardController.getFullDashboard
);

// Admin-only route: compare revenue across all branches
Router.get(
  "/revenue-by-branch",
  authorize("admin"),
  dashboardController.getRevenueByBranch
);

export const dashboardRouter = Router;
