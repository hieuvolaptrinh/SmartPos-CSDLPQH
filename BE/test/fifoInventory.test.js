import test from "node:test";
import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";
import mongoose from "mongoose";
import xlsx from "xlsx";
import { BranchProduct } from "../src/models/branchProductModel.js";
import { ImportReceipt } from "../src/models/importReceiptModel.js";
import { Product } from "../src/models/productModel.js";
import { Receipt } from "../src/models/receiptModel.js";
import { importReceiptService } from "../src/services/importReceiptService.js";
import { receiptService } from "../src/services/receiptService.js";
import { Branch } from "../src/models/branchModel.js";
import { payosService } from "../src/services/payosService.js";
import { socketService } from "../src/services/socketService.js";
import { receiptValidation } from "../src/validations/receiptValidation.js";
import { makeLot, consumeLots, restoreLots, inventoryValue, allocationCost, removeImportLots, reconcileOpeningLots } from "../src/utils/fifoInventory.js";

const id = () => new mongoose.Types.ObjectId();
const branchId = id();
const productId = id();
const firstReceipt = id();
const secondReceipt = id();
const firstDate = new Date("2026-10-01T00:00:00Z");
const secondDate = new Date("2026-10-11T00:00:00Z");
const lot = (quantity, price, receiptId, receivedAt, index = 0) => makeLot(quantity, price, {
  lotId: `${receiptId}:${index}`, importReceiptId: receiptId, receivedAt, source: "import",
});
const inventory = () => ({ productId, stock: 20, lastImportPrice: 20000, stockLots: [
  lot(10, 10000, firstReceipt, firstDate), lot(10, 20000, secondReceipt, secondDate),
] });

// In-memory persistence adapter exercises the actual model methods and their
// compare-and-swap retry. No developer database or payment provider is accessed.
const memoryStock = (products = []) => {
  let state = new BranchProduct({ branchId, products }).toObject();
  const adapter = {
    writes: 0,
    updateOne: async () => ({}),
    findOne: () => ({ lean: async () => mongoose.mongo.BSON.deserialize(mongoose.mongo.BSON.serialize(state)) }),
    collection: { findOneAndUpdate: async (filter, update) => {
      assert.ok(filter.$expr?.$eq, "inventory write must use a snapshot predicate");
      if (!isDeepStrictEqual(state.products, filter.$expr.$eq[1].$literal)) return null;
      state = new BranchProduct({ ...state, products: update.$set.products }).toObject();
      adapter.writes++;
      return state;
    } },
    read: () => state,
  };
  return adapter;
};

test("10 at 10k plus 10 at 20k retains 300k of inventory; selling 12 costs 140k", () => {
  const product = inventory();
  assert.equal(inventoryValue(product.stockLots), 300000);
  const allocation = consumeLots(product, 12);
  assert.deepEqual(allocation.map(a => [a.quantity, a.importPrice]), [[10, 10000], [2, 20000]]);
  assert.equal(allocationCost(allocation), 140000);
  assert.equal(product.stock, 8);
  assert.equal(inventoryValue(product.stockLots), 160000);
  assert.equal(product.lastImportPrice, 20000);
});

test("FIFO orders by receipt time, including restored or out-of-order lots", () => {
  const product = inventory();
  product.stockLots.reverse();
  assert.equal(consumeLots(product, 1)[0].importPrice, 10000);
});

test("cancelling a sale restores the precise original lots and their prices", () => {
  const product = inventory();
  const allocations = consumeLots(product, 12);
  restoreLots(product, 12, allocations);
  assert.equal(inventoryValue(product.stockLots), 300000);
  assert.deepEqual(product.stockLots.map(l => l.remainingQuantity), [10, 10]);
  assert.equal(consumeLots(product, 1)[0].importPrice, 10000);
});

test("insufficient stock leaves all lots unchanged", () => {
  const product = inventory();
  assert.throws(() => consumeLots(product, 21), /Insufficient stock/);
  assert.equal(product.stock, 20);
  assert.equal(inventoryValue(product.stockLots), 300000);
});

test("unknown opening cost stays unknown; explicit zero-price imports remain valid", () => {
  const legacy = { stock: 3, lastImportPrice: 20000 };
  const allocation = consumeLots(legacy, 1);
  assert.equal(allocationCost(allocation), null);
  assert.equal(inventoryValue(legacy.stockLots), null);
  const free = { stock: 1, stockLots: [makeLot(1, 0)] };
  assert.equal(allocationCost(consumeLots(free, 1)), 0);
});

test("negative legacy stock requires explicit reconciliation", () => {
  assert.throws(() => consumeLots({ stock: -1 }, 1), /Tồn kho âm/);
});

test("import cancellation removes only that receipt and restores the previous latest price", () => {
  const product = inventory();
  removeImportLots(product, secondReceipt);
  assert.equal(product.stock, 10);
  assert.equal(product.lastImportPrice, 10000);
  assert.equal(inventoryValue(product.stockLots), 100000);
});

test("cannot cancel an import whose original lot has already been consumed", () => {
  const product = inventory();
  consumeLots(product, 1);
  assert.throws(() => removeImportLots(product, firstReceipt), /đã được xuất/);
  assert.equal(product.stock, 19);
  assert.equal(product.stockLots.length, 2);
});

test("imports preserve distinct lines and receipt prices, including duplicate product lines", async t => {
  t.mock.method(Product, "find", () => ({ select: async () => [{ _id: productId, currentSalePrice: 30000 }] }));
  const db = memoryStock();
  await BranchProduct.bulkIncreaseStock.call(db, branchId, [{ productId, quantity: 10, importPrice: 10000 }], firstReceipt, firstDate);
  await BranchProduct.bulkIncreaseStock.call(db, branchId, [
    { productId, quantity: 4, importPrice: 15000 }, { productId, quantity: 6, importPrice: 20000 },
  ], secondReceipt, secondDate);
  const product = db.read().products[0];
  assert.equal(product.stock, 20);
  assert.equal(product.lastImportPrice, 20000);
  assert.equal(inventoryValue(product.stockLots), 280000);
  assert.equal(product.stockLots.length, 3);
  await assert.rejects(BranchProduct.bulkIncreaseStock.call(db, branchId, [{ productId, quantity: 10, importPrice: 10000 }], firstReceipt), /đã được cập nhật/);
  assert.equal(db.read().products[0].stock, 20);
});

test("duplicate sale lines are allocated atomically and retain all sale fields", async () => {
  const db = memoryStock([inventory()]);
  const items = new Receipt({ listProduct: [
    { productId, productName: "A", quantity: 8, salePrice: 30000 },
    { productId, productName: "A", quantity: 4, salePrice: 30000 },
  ] }).listProduct;
  const reserved = await BranchProduct.reserveReceiptItems.call(db, branchId, items);
  assert.equal(reserved[0].productName, "A");
  assert.equal(reserved[0].costOfGoodsSold, 80000);
  assert.equal(reserved[1].costOfGoodsSold, 60000);
  assert.equal(db.read().products[0].stock, 8);
  await BranchProduct.restoreReceiptItems.call(db, branchId, reserved);
  assert.equal(inventoryValue(db.read().products[0].stockLots), 300000);
});

test("a failing second sale line does not decrement the first product", async () => {
  const db = memoryStock([inventory()]);
  await assert.rejects(BranchProduct.reserveReceiptItems.call(db, branchId, [
    { productId, quantity: 1 }, { productId: id(), quantity: 1 },
  ]), /Không tìm thấy tồn kho/);
  assert.equal(db.writes, 0);
  assert.equal(db.read().products[0].stock, 20);
});

test("concurrent cashiers cannot sell the same final units", async () => {
  const db = memoryStock([inventory()]);
  const results = await Promise.allSettled([
    BranchProduct.reserveReceiptItems.call(db, branchId, [{ productId, quantity: 12 }]),
    BranchProduct.reserveReceiptItems.call(db, branchId, [{ productId, quantity: 12 }]),
  ]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(db.read().products[0].stock, 8);
  assert.equal(inventoryValue(db.read().products[0].stockLots), 160000);
});

test("multi-product import reversal is atomic when any lot has already been sold", async () => {
  const used = inventory();
  consumeLots(used, 1);
  const otherId = id();
  const db = memoryStock([{ productId: otherId, stock: 1, stockLots: [lot(1, 5000, firstReceipt, firstDate)] }, used]);
  await assert.rejects(BranchProduct.bulkDecreaseStock.call(db, branchId, [{ productId: otherId }, { productId }], firstReceipt), /đã được xuất/);
  assert.equal(db.writes, 0);
  assert.equal(db.read().products[0].stock, 1);
});

test("editing a sale recalculates FIFO allocations and can roll back precisely", async () => {
  const db = memoryStock([inventory()]);
  const original = await BranchProduct.reserveReceiptItems.call(db, branchId, [{ productId, quantity: 12 }]);
  const replacement = await BranchProduct.replaceReceiptItems.call(db, branchId, original, [{ productId, quantity: 5 }]);
  assert.equal(replacement[0].costOfGoodsSold, 50000);
  await BranchProduct.replaceReceiptItems.call(db, branchId, replacement, original);
  assert.equal(db.read().products[0].stock, 8);
  assert.deepEqual(db.read().products[0].stockLots.map(l => l.remainingQuantity), [0, 8]);
});

test("receipt validation normalizes numeric input before the service calculates totals", async () => {
  const req = { body: { branchId: String(branchId), listProduct: [{ productId: String(productId), quantity: "10", importPrice: "10000" }] } };
  await receiptValidation.createImportReceipt(req, {}, error => { if (error) throw error; });
  assert.equal(req.body.listProduct[0].quantity, 10);
  assert.equal(req.body.listProduct[0].importPrice, 10000);
});

test("receipt model recalculates totals from each import's own prices", async () => {
  const receipt = new ImportReceipt({ code: "PNTEST", branchId, createdBy: id(), totalAmount: 1, listProduct: [
    { productId, productName: "A", quantity: 10, importPrice: 10000, subtotal: 1 },
    { productId, productName: "A", quantity: 10, importPrice: 20000, subtotal: 1 },
  ] });
  await receipt.validate();
  assert.equal(receipt.totalAmount, 300000);
  assert.deepEqual(receipt.listProduct.map(p => p.subtotal), [100000, 200000]);
});

test("manual receipt service ignores injected totals and completed status", async t => {
  t.mock.method(Branch, "findBranchById", async () => ({ _id: branchId }));
  t.mock.method(Product, "find", () => ({ select: async () => [{ _id: productId, name: "A" }] }));
  t.mock.method(ImportReceipt, "createImportReceipt", async data => data);
  const receipt = await importReceiptService.create({ branchId, totalAmount: 1, status: "completed", listProduct: [
    { productId, quantity: 10, importPrice: 10000, subtotal: 1 },
  ] }, { role: "admin", userId: id() });
  assert.equal(receipt.totalAmount, 100000);
  assert.equal(receipt.status, "pending");
});

test("Excel requires a purchase price and a positive integer quantity", async () => {
  const buffer = rows => {
    const book = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(book, xlsx.utils.json_to_sheet(rows), "Import");
    return xlsx.write(book, { type: "buffer", bookType: "xlsx" });
  };
  const preview = await importReceiptService.previewImportReceipt(buffer([
    { "Tên hàng": "A", "Nhóm hàng": "Test", "Số lượng": 1 },
    { "Tên hàng": "B", "Nhóm hàng": "Test", "Số lượng": -1, "Giá vốn": 10000 },
  ]));
  assert.ok(preview.validationErrors.some(e => e.includes("Giá vốn")));
  assert.ok(preview.validationErrors.some(e => e.includes("nguyên dương")));
  const valid = await importReceiptService.previewImportReceipt(buffer([
    { "Tên hàng": "A", "Nhóm hàng": "Test", "Số lượng": 10, "Giá vốn": 10000 },
    { "Tên hàng": "B", "Nhóm hàng": "Test", "Số lượng": 10, "Giá vốn": 20000 },
  ]));
  assert.equal(valid.totalAmount, 300000);
  assert.deepEqual(valid.validationErrors, []);
});

test("opening reconciliation prices only remaining unknown units and preserves old sale allocations", () => {
  const product = { stock: 10, lastImportPrice: 20000 };
  const oldSale = consumeLots(product, 2);
  reconcileOpeningLots(product, [{ quantity: 3, importPrice: 10000 }, { quantity: 5, importPrice: 20000 }]);
  assert.equal(product.stock, 8);
  assert.equal(inventoryValue(product.stockLots), 130000);
  assert.equal(allocationCost(oldSale), null);
  restoreLots(product, 2, oldSale);
  assert.equal(product.stock, 10);
  assert.equal(inventoryValue(product.stockLots), null);
});

test("opening reconciliation rejects mismatched quantities without changing the inventory", () => {
  const product = { stock: 10 };
  assert.throws(() => reconcileOpeningLots(product, [{ quantity: 9, importPrice: 10000 }]), /Tổng số lượng/);
  assert.equal(product.stockLots[0].remainingQuantity, 10);
});

test("stock corrections consume FIFO and never reprice existing imported lots", async () => {
  const db = memoryStock([inventory()]);
  await BranchProduct.bulkUpdateStock.call(db, branchId, [{ productId, stock: 8 }]);
  assert.equal(inventoryValue(db.read().products[0].stockLots), 160000);
  await BranchProduct.bulkUpdateStock.call(db, branchId, [{ productId, stock: 10, importPrice: 30000 }]);
  assert.equal(inventoryValue(db.read().products[0].stockLots), 220000);
  assert.deepEqual(db.read().products[0].stockLots.map(l => l.importPrice), [10000, 20000, 30000]);
});

test("two confirmation requests apply an import exactly once", async t => {
  const db = memoryStock();
  const receipt = { _id: firstReceipt, branchId, status: "pending", isError: false, listProduct: [{ productId, quantity: 10, importPrice: 10000 }] };
  t.mock.method(Product, "find", () => ({ select: async () => [{ _id: productId, currentSalePrice: 30000 }] }));
  t.mock.method(ImportReceipt, "findById", async () => ({ ...receipt }));
  t.mock.method(ImportReceipt, "findOneAndUpdate", async () => {
    if (receipt.status !== "pending") return null;
    receipt.status = "processing";
    return receipt;
  });
  t.mock.method(ImportReceipt, "findByIdAndUpdate", async (_id, update) => Object.assign(receipt, update.$set));
  t.mock.method(BranchProduct, "bulkIncreaseStock", (...args) => BranchProduct.schema.statics.bulkIncreaseStock.call(db, ...args));
  const results = await Promise.allSettled([importReceiptService.confirm(firstReceipt), importReceiptService.confirm(firstReceipt)]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(db.read().products[0].stock, 10);
  assert.equal(receipt.status, "completed");
  assert.ok(receipt.completedAt instanceof Date);
});

test("cancelled imports cannot be confirmed again", async t => {
  t.mock.method(ImportReceipt, "findById", async () => ({ status: "cancelled" }));
  const movement = t.mock.method(BranchProduct, "bulkIncreaseStock", async () => { throw new Error("must not move stock"); });
  await assert.rejects(importReceiptService.confirm(firstReceipt), /chờ xác nhận/);
  assert.equal(movement.mock.callCount(), 0);
});

test("retrying an Excel import finishes its pending receipt and never adds stock twice", async t => {
  const user = { role: "manager", branchId, userId: id() };
  const importKey = "2e687f40-54fe-4568-94ef-b3f10c53c27d";
  const receipt = { _id: firstReceipt, branchId, status: "pending", isError: false,
    listProduct: [{ productId, quantity: 10, importPrice: 10000 }] };
  t.mock.method(ImportReceipt, "findOne", async filter => {
    assert.deepEqual(filter, { branchId, importKey });
    return { ...receipt };
  });
  t.mock.method(ImportReceipt, "findById", async () => ({ ...receipt }));
  t.mock.method(ImportReceipt, "findOneAndUpdate", async (_filter, update) => Object.assign(receipt, update.$set));
  t.mock.method(ImportReceipt, "findByIdAndUpdate", async (_id, update) => Object.assign(receipt, update.$set));
  const movement = t.mock.method(BranchProduct, "bulkIncreaseStock", async () => {});

  const completed = await importReceiptService.importReceiptFromExcel(null, user, { importKey });
  const replay = await importReceiptService.importReceiptFromExcel(null, user, { importKey });

  assert.equal(completed.status, "completed");
  assert.equal(replay.status, "completed");
  assert.equal(replay._id, firstReceipt);
  assert.equal(movement.mock.callCount(), 1);
});

test("cash receipt keeps FIFO lot allocations and snapshots weighted-average cost", async t => {
  const db = memoryStock([{ ...inventory(), avgCost: 15000 }]);
  const receiptId = id();
  let saved;
  t.mock.method(Branch, "findBranchById", async () => ({ _id: branchId }));
  t.mock.method(Product, "findProductById", async () => ({ _id: productId, name: "A", currentSalePrice: 30000 }));
  t.mock.method(BranchProduct, "getProductInfo", async () => ({ stock: 20, salePrice: 30000 }));
  t.mock.method(BranchProduct, "reserveReceiptItems", (...args) => BranchProduct.schema.statics.reserveReceiptItems.call(db, ...args));
  t.mock.method(Receipt, "createReceipt", async data => { saved = data; return { _id: receiptId }; });
  t.mock.method(Receipt, "findById", () => {
    const query = { populate: () => query, lean: async () => saved };
    return query;
  });
  const receipt = await receiptService.create({ branchId, paymentMethod: "cash", listProduct: [{ productId, quantity: 12, salePrice: 30000 }] }, { role: "admin", userId: id() });
  assert.equal(receipt.totalAmount, 360000);
  assert.equal(receipt.totalCostOfGoodsSold, 180000);
  assert.equal(receipt.listProduct[0].costingMethod, "weighted-average");
  assert.deepEqual(receipt.listProduct[0].stockAllocations.map(a => a.quantity), [10, 2]);
});

test("cash receipt persistence failure restores all original lots", async t => {
  const db = memoryStock([inventory()]);
  t.mock.method(Branch, "findBranchById", async () => ({ _id: branchId }));
  t.mock.method(Product, "findProductById", async () => ({ _id: productId, name: "A", currentSalePrice: 30000 }));
  t.mock.method(BranchProduct, "getProductInfo", async () => ({ stock: 20, salePrice: 30000 }));
  t.mock.method(BranchProduct, "reserveReceiptItems", (...args) => BranchProduct.schema.statics.reserveReceiptItems.call(db, ...args));
  t.mock.method(BranchProduct, "restoreReceiptItems", (...args) => BranchProduct.schema.statics.restoreReceiptItems.call(db, ...args));
  t.mock.method(Receipt, "createReceipt", async () => { throw new Error("simulated write failure"); });
  await assert.rejects(receiptService.create({ branchId, paymentMethod: "cash", listProduct: [{ productId, quantity: 12, salePrice: 30000 }] }, { role: "admin", userId: id() }), /simulated write failure/);
  assert.equal(db.read().products[0].stock, 20);
  assert.equal(inventoryValue(db.read().products[0].stockLots), 300000);
});

test("legacy snapshot is compared without adding Mongoose defaults", async () => {
  const snapshot = { _id: id(), branchId, products: [{ _id: id(), productId, stock: 3, avgCost: 0 }] };
  let written;
  const db = {
    findOne: () => ({ lean: async () => snapshot }),
    collection: { findOneAndUpdate: async (filter, update, options) => {
      assert.deepEqual(filter.$expr.$eq[1].$literal, snapshot.products);
      assert.equal(filter.$expr.$eq[1].$literal[0].stockLots, undefined);
      assert.equal(filter.$expr.$eq[1].$literal[0].status, undefined);
      assert.equal(options.returnDocument, "after");
      written = update.$set.products;
      return { ...snapshot, products: written };
    } },
  };
  const items = await BranchProduct.reserveReceiptItems.call(db, branchId, [{ productId, quantity: 1 }]);
  assert.equal(written[0].stock, 2);
  assert.equal(written[0].stockLots[0].remainingQuantity, 2);
  assert.equal(items[0].costOfGoodsSold, null);
});

test("changing the price matches the branch when stock rows share an ID", async () => {
  const sharedRowId = id();
  const secondBranch = id();
  const rows = [branchId, secondBranch].map(branch => ({ branch, price: null }));
  const model = {
    async findOneAndUpdate(filter, update) {
      assert.equal(filter.products.$elemMatch._id, sharedRowId);
      const row = rows.find(entry => entry.branch === filter.branchId && entry.price === filter.products.$elemMatch.salePrice);
      if (!row) return null;
      row.price = update.$set["products.$.salePrice"];
      return row;
    },
  };

  const changePrice = BranchProduct.schema.statics.updateSalePrice.bind(model);
  await changePrice(branchId, sharedRowId, 12000, null);
  await changePrice(secondBranch, sharedRowId, 15000, null);
  assert.deepEqual(rows.map(row => row.price), [12000, 15000]);
});

test("paid transfer receipt stores FIFO cost and duplicate payment checks do not resell", async t => {
  const db = memoryStock([inventory()]);
  const receipt = { _id: id(), code: "HDTEST", branchId, status: "pending", isError: false,
    totalAmount: 360000, listProduct: [{ productId, productName: "A", quantity: 12, salePrice: 30000 }], paymentInfo: { status: "pending" } };
  t.mock.method(Receipt, "findReceiptByOrderCode", async () => receipt);
  t.mock.method(Branch, "findOne", () => ({ select: () => ({ lean: async () => ({ _id: branchId }) }) }));
  t.mock.method(payosService, "getPaymentInfo", async () => ({ status: "PAID", amountPaid: 360000 }));
  t.mock.method(Receipt, "findOneAndUpdate", async () => {
    if (receipt.status !== "pending") return null;
    receipt.status = "processing";
    receipt.paymentInfo.status = "paid";
    return receipt;
  });
  t.mock.method(Receipt, "findByIdAndUpdate", async (_id, update) => Object.assign(receipt, update.$set));
  t.mock.method(BranchProduct, "reserveReceiptItems", (...args) => BranchProduct.schema.statics.reserveReceiptItems.call(db, ...args));
  t.mock.method(socketService, "broadcastPaymentSuccess", () => {});
  await receiptService.checkPaymentStatus(123);
  await receiptService.checkPaymentStatus(123);
  assert.equal(receipt.status, "completed");
  assert.equal(receipt.totalCostOfGoodsSold, 140000);
  assert.equal(db.read().products[0].stock, 8);
});

test("cancelling a completed import requires an adjustment and preserves inventory", async t => {
  const product = inventory();
  consumeLots(product, 1);
  const db = memoryStock([product]);
  const receipt = { _id: firstReceipt, branchId, status: "completed", isError: false, listProduct: [{ productId, quantity: 10, importPrice: 10000 }] };
  t.mock.method(ImportReceipt, "findById", async () => ({ ...receipt }));
  t.mock.method(ImportReceipt, "findOneAndUpdate", async () => { receipt.status = "processing"; return receipt; });
  t.mock.method(ImportReceipt, "updateStatus", async (_id, status) => { receipt.status = status; });
  t.mock.method(BranchProduct, "bulkDecreaseStock", (...args) => BranchProduct.schema.statics.bulkDecreaseStock.call(db, ...args));
  await assert.rejects(importReceiptService.cancel(firstReceipt, { role: "manager", branchId }), /điều chỉnh tồn kho/);
  assert.equal(receipt.status, "completed");
  assert.equal(db.read().products[0].stock, 19);
});
