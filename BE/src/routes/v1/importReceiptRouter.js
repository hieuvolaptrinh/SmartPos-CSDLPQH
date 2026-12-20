import express from "express";
import { importReceiptController } from "../../controllers/importReceiptController.js";
import { receiptValidation } from "../../validations/receiptValidation.js";
import { authMiddleware, authorize } from "../../middlewares/authMiddleware.js";
import { injectUserBranch, validateRecordBranchAccess, checkBranchAccess } from "../../middlewares/branchMiddleware.js";
import { importReceiptService } from "../../services/importReceiptService.js";

const Router = express.Router();

Router.use(authMiddleware);
// Admin manages all branches. Manager access is restricted to the assigned branch.
Router.use(authorize("admin", "manager"));

// Get routes - apply injectUserBranch để manager chỉ xem được chi nhánh của mình
Router.get("/", injectUserBranch(), importReceiptController.getAll);
Router.get("/date-range", injectUserBranch(), importReceiptController.getByDateRange);
Router.get("/total", injectUserBranch(), importReceiptController.getTotalImport);

// Error receipts routes
Router.get("/errors", injectUserBranch(), importReceiptController.getAllErrorReceipts);
Router.get("/errors/stats", injectUserBranch(), importReceiptController.getErrorStats);

// Get by code - cần validate branch access
Router.get(
  "/code/:code",
  validateRecordBranchAccess(async (req) => {
    const receipt = await importReceiptService.getByCode(req.params.code);
    return receipt?.branchId;
  }),
  importReceiptController.getByCode
);

// Get by barcode - cần validate branch access
Router.get(
  "/barcode/:barcode",
  validateRecordBranchAccess(async (req) => {
    const receipt = await importReceiptService.getByBarcode(req.params.barcode);
    return receipt?.branchId;
  }),
  importReceiptController.getByBarcode
);

// Get by branch - cần check branch access
Router.get("/branch/:branchId", checkBranchAccess, importReceiptController.getByBranch);

Router.get("/supplier-stats", injectUserBranch(), importReceiptController.supplierStats);
Router.patch("/:id/supplier", receiptValidation.changeSupplier, importReceiptController.changeSupplier);
Router.get("/stats", injectUserBranch(), importReceiptController.getStats);

Router.get(
  "/:id",
  validateRecordBranchAccess(async (req) => {
    const receipt = await importReceiptService.getById(req.params.id);
    return receipt?.branchId;
  }),
  importReceiptController.getById
);


Router.post(
  "/",
  injectUserBranch({ requireBranchForWrite: true }),
  receiptValidation.createImportReceipt,
  importReceiptController.create
);

Router.post("/:id/receive-batch", receiptValidation.receiveBatch, importReceiptController.receiveBatch);
Router.put("/:id", receiptValidation.edit, importReceiptController.edit);
Router.patch("/:id/expected-date", receiptValidation.changeExpectedDate, importReceiptController.changeExpectedDate);
Router.patch("/:id/close-short", receiptValidation.closeShort, importReceiptController.closeShort);
Router.patch("/:id/confirm", receiptValidation.confirm, importReceiptController.confirm);
Router.patch("/:id/cancel", importReceiptController.cancel);

// Mark as error - Admin & Manager, with branch access check
Router.patch(
  "/:id/mark-error",
  validateRecordBranchAccess(async (req) => {
    const receipt = await importReceiptService.getById(req.params.id);
    return receipt?.branchId;
  }),
  importReceiptController.markAsError
);

// Delete error receipt - Admin & Manager, with branch access check
Router.delete(
  "/errors/:id",
  authorize("manager"),
  validateRecordBranchAccess(async (req) => {
    const receipt = await importReceiptService.getById(req.params.id);
    return receipt?.branchId;
  }),
  importReceiptController.deleteErrorReceipt
);

export const importReceiptRouter = Router;
