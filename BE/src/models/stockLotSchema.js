import mongoose, { Schema } from "mongoose";

export const stockLotSchema = new Schema({
  lotId: { type: String, required: true },
  batchCode: String,
  importReceiptId: { type: Schema.Types.ObjectId, ref: "ImportReceipt", default: null },
  receivedAt: { type: Date, required: true },
  quantity: { type: Number, required: true, min: 0, validate: Number.isInteger },
  remainingQuantity: { type: Number, required: true, min: 0, validate: [
    { validator: Number.isInteger, message: "Lot quantity must be an integer" },
    { validator: function (value) { return value <= this.quantity; }, message: "Remaining quantity exceeds original lot quantity" },
  ] },
  importPrice: { type: Number, default: null, min: 0, validate: value => value == null || Number.isFinite(value) },
  source: { type: String, enum: ["import", "opening", "adjustment", "legacy_return"], required: true },
}, { _id: false });

export const stockAllocationSchema = new mongoose.Schema({
  lotId: { type: String, required: true },
  quantity: { type: Number, required: true, min: 1, validate: Number.isInteger },
  importPrice: { type: Number, default: null, min: 0, validate: value => value == null || Number.isFinite(value) },
}, { _id: false });
