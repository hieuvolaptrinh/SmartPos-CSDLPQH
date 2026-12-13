import express from "express";
import { productController } from "../../controllers/productController.js";
import { productValidation } from "../../validations/productValidation.js";
import { authMiddleware, authorize } from "../../middlewares/authMiddleware.js";
import { injectUserBranch } from "../../middlewares/branchMiddleware.js";

const Router = express.Router();

Router.use(authMiddleware);

// Get routes - inject branchId cho staff để lấy giá theo chi nhánh
Router.get("/next-barcode", productController.getNextBarcode);
Router.get("/stats", productController.getStats);
Router.get("/stats/category", injectUserBranch({ requireBranchForWrite: false }), productController.getCategoryStats);
Router.get("/", productController.getAll);
Router.get("/search", injectUserBranch({ requireBranchForWrite: false }), productController.search);
Router.get("/barcode/:barcode", injectUserBranch({ requireBranchForWrite: false }), productController.getByBarcode);
Router.get("/category/:categoryId", productController.getByCategory);
Router.get("/:id", injectUserBranch({ requireBranchForWrite: false }), productController.getById);

// Admin and Manager can manage products (Staff can only manage stock via stock API)
Router.post(
  "/",
  authorize("admin", "manager"),
  productValidation.create,
  productController.create
);

Router.put(
  "/:id",
  authorize("admin", "manager"),
  productValidation.update,
  productController.update
);

Router.patch(
  "/:id/price",
  authorize("admin", "manager"),
  productValidation.updatePrice,
  productController.updateSalePrice
);

// Only Admin can delete global catalog products
Router.delete(
  "/bulk",
  authorize("admin"),
  productController.removeMany
);

Router.delete("/:id", authorize("admin"), productController.remove);

export const productRouter = Router;
