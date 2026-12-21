import express from "express";
import { StatusCodes } from "http-status-codes";
import { authRouter } from "./authRouter.js";
import { userRouter } from "./userRouter.js";
import { branchRouter } from "./branchRouter.js";
import { categoryRouter } from "./categoryRouter.js";
import { productRouter } from "./productRouter.js";
import { stockRouter } from "./stockRouter.js";
import { uploadRouter } from "./uploadRouter.js";
import { importReceiptRouter } from "./importReceiptRouter.js";
import { receiptRouter } from "./receiptRouter.js";
import { dashboardRouter } from "./dashboardRouter.js";
import { importRouter } from "./importRouter.js";
import { exportRouter } from "./exportRouter.js";

import { supplierRouter } from "./supplierRouter.js";
import { assistantRouter } from "./assistantRouter.js";

const Router = express.Router();
Router.use("/supplier", supplierRouter);
Router.use("/assistant", assistantRouter);

Router.get("/status", (req, res) => {
  res.status(StatusCodes.OK).json({ message: "APIs V1 ready to use!" });
});

// Auth & User
Router.use("/auth", authRouter);
Router.use("/user", userRouter);

// Branch & Stock
Router.use("/branch", branchRouter);
Router.use("/stock", stockRouter);

// Category & Product
Router.use("/category", categoryRouter);
Router.use("/product", productRouter);

// Receipts
Router.use("/import-receipt", importReceiptRouter);
Router.use("/receipt", receiptRouter);
Router.use("/receipts", receiptRouter); // Alias with 's' for PayOS webhook compatibility

// Dashboard
Router.use("/dashboard", dashboardRouter);

// Upload
Router.use("/upload", uploadRouter);

// Import & Export
Router.use("/import", importRouter);
Router.use("/export", exportRouter);

export const APIs_V1 = {
  Router,
};
