import express from "express";
import { StatusCodes } from "http-status-codes";
import { authRouter } from "./authRouter.js";
import { userRouter } from "./userRouter.js";
import { branchRouter } from "./branchRouter.js";

const Router = express.Router();

Router.get("/status", (req, res) => {
  res.status(StatusCodes.OK).json({ message: "APIs V1 ready to use!" });
});

// Auth & User
Router.use("/auth", authRouter);
Router.use("/user", userRouter);

// Branch
Router.use("/branch", branchRouter);

export const APIs_V1 = {
  Router,
};
