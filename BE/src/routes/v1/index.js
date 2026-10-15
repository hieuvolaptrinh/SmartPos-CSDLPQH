import express from "express";
import { StatusCodes } from "http-status-codes";
import { authRouter } from "./authRouter.js";
import { userRouter } from "./userRouter.js";
import { branchRouter } from "./branchRouter.js";
import { categoryRouter } from "./categoryRouter.js";
import { productRouter } from "./productRouter.js";
import { stockRouter } from "./stockRouter.js";
import { uploadRouter } from "./uploadRouter.js";

const Router = express.Router();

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

// Upload
Router.use("/upload", uploadRouter);

export const APIs_V1 = {
  Router,
};

