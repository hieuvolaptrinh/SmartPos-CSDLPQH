import mongoose, { Schema } from "mongoose";

const supplierSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, immutable: true },
    name: { type: String, required: true, trim: true, maxlength: 200 },
    phone: { type: String, default: "" },
    address: { type: String, default: "" },
    note: { type: String, default: "" },
    active: { type: Boolean, default: true },
    disabledBranchIds: [{ type: Schema.Types.ObjectId, ref: "Branch" }],
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    createdBranchId: { type: Schema.Types.ObjectId, ref: "Branch" },
  },
  { timestamps: true },
);

export const Supplier = mongoose.model("Supplier", supplierSchema);
