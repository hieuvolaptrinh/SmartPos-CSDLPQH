import mongoose, { Schema } from "mongoose";

// One retrievable summary. `key` identifies what it describes (type + scope + period),
// so a re-sync updates the same document instead of adding another.
const ragChunkSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    type: { type: String, required: true },
    // "all" = whole system (admin only), "public" = definitions, otherwise a branch id.
    scope: { type: String, required: true, index: true },
    branchName: { type: String, default: "" },
    period: { type: String, default: "" },
    title: { type: String, required: true },
    data: { type: Schema.Types.Mixed, required: true },
    text: { type: String, required: true },
    hash: { type: String, required: true },
    embedHash: { type: String, required: true },
    embedding: { type: [Number], required: true },
    syncedAt: { type: Date, required: true },
  },
  { versionKey: false },
);

export const RagChunk = mongoose.model("RagChunk", ragChunkSchema);
