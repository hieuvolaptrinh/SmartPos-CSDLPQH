import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import express from "express";
import mongoose from "mongoose";
import XLSX from "xlsx";
import { contribution } from "../src/services/supplierStats.js";
import { Supplier } from "../src/models/supplierModel.js";
import { ImportReceipt } from "../src/models/importReceiptModel.js";
import { BranchProduct } from "../src/models/branchProductModel.js";
import { StockMovement } from "../src/models/stockMovementModel.js";
import { Branch } from "../src/models/branchModel.js";
import { User } from "../src/models/userModel.js";
import { Product } from "../src/models/productModel.js";
import { available } from "../src/services/supplierService.js";

test("supplier availability respects both levels of suspension", () => {
  const supplier = { active: true, disabledBranchIds: ["A"] };
  assert.equal(available(supplier, "A"), false);
  assert.equal(available(supplier, "B"), true);
  assert.equal(available({ ...supplier, active: false }, "B"), false);
});

test("period totals respect delivery dates and prices, current balance uses order price", () => {
  const range = { $gte: new Date("2026-02-01"), $lte: new Date("2026-02-28") };
  const receipt = {
    createdAt: new Date("2026-01-15"),
    status: "partially_received",
    totalAmount: 1000000,
    listProduct: [{ quantity: 100, receivedQuantity: 60, importPrice: 10000 }],
    receivingBatches: [
      { receivedAt: new Date("2026-02-10"), batchTotalAmount: 660000, items: [{ quantity: 60 }] },
      {
        receivedAt: new Date("2026-02-11"),
        batchTotalAmount: 0,
        items: [{ quantity: 0, rejectedQuantity: 10 }],
      },
    ],
  };
  assert.deepEqual(contribution(receipt, range), { ordered: 0, received: 660000, waiting: 400000 });
  receipt.status = "completed";
  assert.deepEqual(contribution(receipt, range), { ordered: 0, received: 660000, waiting: 0 });
  delete receipt.receivingBatches;
  assert.deepEqual(contribution(receipt), { ordered: 1000000, received: 1000000, waiting: 0 });
});

// Opt in with an isolated local mongod. Never connect to the application's configured DB.
test(
  "supplier HTTP workflow with two branches, concurrent corrections and Excel retries",
  { skip: !process.env.SMARTPOS_TEST_MONGO_PORT, timeout: 45000 },
  async (t) => {
    const port = Number(process.env.SMARTPOS_TEST_MONGO_PORT);
    const dbName = "smartpos_test_" + randomUUID().replaceAll("-", "");
    await mongoose.connect("mongodb://127.0.0.1:" + port + "/" + dbName, { serverSelectionTimeoutMS: 5000 });
    t.after(async () => {
      try {
        if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
      } finally {
        await mongoose.disconnect();
      }
    });
    process.env.JWT_SECRET = randomUUID();
    const { jwtConfig } = await import("../src/config/jwt.js");
    const { supplierRouter } = await import("../src/routes/v1/supplierRouter.js");
    const { importReceiptRouter } = await import("../src/routes/v1/importReceiptRouter.js");
    const { importRouter } = await import("../src/routes/v1/importRouter.js");
    const app = express();
    app.use(express.json());
    app.use("/supplier", supplierRouter);
    app.use("/import-receipt", importReceiptRouter);
    app.use("/import", importRouter);
    app.use((err, req, res, next) => res.status(err.statusCode || 500).json({ message: err.message }));
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => server.close());
    const base = "http://127.0.0.1:" + server.address().port;
    const id = () => new mongoose.Types.ObjectId();
    const a = id(),
      b = id(),
      productId = id();
    await Branch.collection.insertMany([
      { _id: a, branchName: "A" },
      { _id: b, branchName: "B" },
    ]);
    await Product.collection.insertOne({ _id: productId, name: "Cola", barcode: "123456", status: "active" });
    await Promise.all([ImportReceipt.init(), Supplier.init()]);
    async function actor(role, branchId) {
      const userId = id();
      await User.collection.insertOne({
        _id: userId,
        role,
        branchId,
        userName: String(userId),
        status: "active",
      });
      const token = jwtConfig.generateAccessToken({ userId });
      return async (path, method = "GET", body, status) => {
        const file = body instanceof FormData;
        const res = await fetch(base + path, {
          method,
          headers: { Authorization: "Bearer " + token, ...(!file && { "Content-Type": "application/json" }) },
          body: file ? body : JSON.stringify(body),
        });
        const json = await res.json();
        assert.ok(
          status ? res.status === status : res.ok,
          method + " " + path + " " + res.status + " " + json.message,
        );
        return json.data;
      };
    }
    const admin = await actor("admin"),
      manager = await actor("manager", a);
    const other = await actor("manager", b),
      staff = await actor("staff", a);
    await staff("/supplier", "GET", undefined, 403);
    const first = await manager("/supplier", "POST", { name: "Minh Phát" });
    const second = await admin("/supplier", "POST", { name: "Thành Công" });
    const route = "/supplier/" + first._id;
    await manager(route, "PATCH", { name: "Minh Phát A" });
    const lines = { listProduct: [{ productId, quantity: 10, importPrice: 10000 }] };
    const create = { ...lines, supplierId: first._id };
    const receipt = await manager("/import-receipt", "POST", create);
    const path = "/import-receipt/" + receipt._id;
    await other("/import-receipt", "POST", create);
    await manager(route, "PATCH", { name: "Khác" }, 403);
    await manager(route + "/branches/" + b + "/status", "PATCH", { active: false }, 403);
    await manager(route + "/branches/" + a + "/status", "PATCH", { active: false });
    assert.equal((await manager("/supplier?status=active")).total, 1);
    assert.equal((await other("/supplier?status=active")).total, 2);
    await manager("/import-receipt", "POST", create, 409);
    await manager(path + "/confirm", "PATCH", { revision: 0 });
    const stock = await BranchProduct.findOne({ branchId: a }).lean();
    assert.equal(stock.products[0].stock, 10);
    const update = { revision: 1, supplierId: second._id };
    await other(path + "/supplier", "PATCH", update, 403);
    const edits = await Promise.allSettled([
      manager(path + "/supplier", "PATCH", update),
      manager(path + "/supplier", "PATCH", update),
    ]);
    assert.equal(edits.filter((r) => r.status === "fulfilled").length, 1);
    assert.match(edits.find((r) => r.status === "rejected").reason.message, /409/);
    await manager(path + "/supplier", "PATCH", update, 409);
    const changed = await admin(path + "/supplier", "PATCH", { supplierId: null, revision: 2 });
    assert.equal(changed.supplierHistory.length, 2);
    assert.deepEqual(await BranchProduct.findOne({ branchId: a }).lean(), stock);
    assert.equal(await StockMovement.countDocuments({ branchId: a }), 1);
    const stats = "/import-receipt/supplier-stats";
    assert.equal((await manager(stats)).rows[0].id, "unknown");
    await manager(stats + "?branchId=" + b, "GET", undefined, 403);
    const key = randomUUID();
    function excel(supplierId) {
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(
        book,
        XLSX.utils.json_to_sheet([
          { "Mã vạch": "123456", "Tên hàng": "Cola", "Số lượng": 3, "Giá nhập": 12000 },
        ]),
        "Test",
      );
      const form = new FormData();
      form.append(
        "file",
        new Blob([XLSX.write(book, { type: "buffer", bookType: "xlsx" })], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
        "test.xlsx",
      );
      form.append("importKey", key);
      if (supplierId) form.append("supplierId", supplierId);
      return form;
    }
    const imported = await manager("/import/receipt", "POST", excel(second._id));
    assert.equal(imported.supplierId, second._id);
    await manager("/import-receipt/" + imported._id + "/supplier", "PATCH", {
      supplierId: null,
      revision: imported.revision,
    });
    const replay = await manager("/import/receipt", "POST", excel(second._id));
    assert.equal(replay.supplierId, null);
    assert.equal(await StockMovement.countDocuments({ branchId: a }), 2);
    const report = await manager(stats + "?supplierId=unknown&detail=true");
    assert.equal(report.rows[0].received, 136000);
    assert.equal(report.details.length, 2);
    assert.equal((await admin(stats)).rows.length, 2);
    await admin(route + "/status", "PATCH", { active: false });
    assert.equal((await other(route)).available, false);
    await admin(route + "/status", "PATCH", { active: true });
    assert.equal((await manager(route)).available, false);
    assert.equal((await other(route)).available, true);
    await manager(route + "/branches/" + a + "/status", "PATCH", { active: true });
    const manual = await manager("/import-receipt", "POST", lines);
    const pending = "/import-receipt/" + manual._id;
    await manager(pending, "PUT", { ...create, revision: 0 });
    await manager(pending + "/receive-batch", "POST", {
      revision: 1,
      requestId: randomUUID(),
      items: [{ lineIndex: 0, quantity: 6, importPrice: 11000, rejectedQuantity: 1 }],
    });
    await manager(route + "/branches/" + a + "/status", "PATCH", { active: false });
    const partial = (await manager(stats + "?supplierId=" + first._id)).rows[0];
    assert.equal(partial.waiting, 40000);
    assert.equal(partial.received, 66000);
    await manager(pending + "/close-short", "PATCH", { revision: 2, reason: "Ngừng giao thêm" });
    const closed = (await manager(stats + "?supplierId=" + first._id)).rows[0];
    assert.equal(closed.waiting, 0);
    assert.equal(closed.received, 66000);
    const blank = excel();
    blank.set("importKey", randomUUID());
    const anonymous = await manager("/import/receipt", "POST", blank);
    assert.equal(anonymous.supplierId, null);
    const totals = await manager(stats);
    const expected = await ImportReceipt.getTotalImportByDateRange(null, null, a);
    assert.equal(
      totals.rows.reduce((sum, r) => sum + r.received, 0),
      expected.totalAmount,
    );
  },
);
