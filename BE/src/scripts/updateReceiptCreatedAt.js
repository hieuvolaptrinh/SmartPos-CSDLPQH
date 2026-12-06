import "dotenv/config";
import mongoose from "mongoose";
import { Receipt } from "../models/receiptModel.js";

async function main(args) {
  if (args.length > 1 || (args.length && args[0] !== "--apply")) {
    throw new Error("Cách dùng: node src/scripts/updateReceiptCreatedAt.js [--apply]");
  }

  await mongoose.connect(process.env.MONGO_DB_URI, {
    dbName: process.env.DATABASE_NAME,
    autoIndex: false,
    autoCreate: false,
  });
  const collection = Receipt.collection;
  console.log(`Đích: ${mongoose.connection.name}.${collection.name}`);
  if (!args.length) {
    console.log(`Xem trước: ${await collection.countDocuments({})} hóa đơn bán hàng trên tất cả chi nhánh.`);
    return;
  }

  // Use the collection directly because Mongoose treats createdAt as immutable.
  const createdAt = new Date();
  const result = await collection.updateMany({}, { $set: { createdAt } });
  console.log(`Thời điểm: ${createdAt.toISOString()}. Khớp: ${result.matchedCount}. Đã sửa: ${result.modifiedCount}.`);
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
