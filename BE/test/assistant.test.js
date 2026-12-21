import test from "node:test";
import assert from "node:assert/strict";
import { buildChunks, makeChunk } from "../src/services/assistantChunks.js";
import { planSync, questionHints, rankChunks, scopeFilter, cosine } from "../src/services/assistantService.js";

const now = new Date("2026-12-21T03:00:00Z"); // 10:00 on 21/12/2026 in Vietnam
const sale = (branchId, day, revenue, cost, orders = 1) => ({
  branchId, day, revenue, cost, costedRevenue: revenue, uncostedOrders: 0, orders, cash: revenue, card: 0, transfer: 0,
});
const facts = () => ({
  branches: [{ id: "A", name: "Chi nhánh Quận 1 (Flagship)" }, { id: "B", name: "Chi nhánh Quận 3" }],
  catalog: new Map([["p1", { name: "Áo sơ mi", barcode: "SP001", category: "Áo" }], ["p2", { name: "Quần kaki", barcode: "SP002", category: "Quần" }]]),
  salesDaily: [sale("A", "2026-12-21", 1000, 600, 2), sale("A", "2026-12-20", 500, 300), sale("B", "2026-12-21", 400, 100), sale("A", "2026-11-30", 2000, 1500, 3)],
  productSales: [
    { branchId: "A", productId: "p1", month: "2026-12", name: "Áo sơ mi", quantity: 3, revenue: 900, cost: 500, costedRevenue: 900 },
    { branchId: "B", productId: "p2", month: "2026-12", name: "Quần kaki", quantity: 3, revenue: 400, cost: 100, costedRevenue: 400 },
  ],
  imports: [{
    _id: "r1", code: "PN001", branchId: "A", supplierId: "s1", supplierName: "Minh Phát", createdAt: new Date("2026-12-01T03:00:00Z"),
    totalAmount: 1000, receivedAmount: 600, status: "partially_received", isError: false, expectedDeliveryDate: new Date("2026-12-10T16:59:59Z"),
    listProduct: [{ quantity: 10, receivedQuantity: 6, importPrice: 100 }],
    receivingBatches: [{ receivedAt: new Date("2026-12-05T03:00:00Z"), batchTotalAmount: 600, items: [{ quantity: 6 }] }],
  }],
  suppliers: new Map([["s1", "NCC-1 · Minh Phát"]]),
  inventory: [{ branchId: "A", products: [{ productId: "p1", stock: 0, minStock: 5, salePrice: 300, avgCost: 200 }, { productId: "p2", stock: 8, minStock: 2, salePrice: 400, avgCost: null }] }],
});
const find = (chunks, key) => chunks.find((chunk) => chunk.key === key);

test("chunks carry the same revenue and profit figures as the dashboard definitions", () => {
  const chunks = buildChunks(facts(), now);
  assert.equal(new Set(chunks.map((chunk) => chunk.key)).size, chunks.length);

  const all = find(chunks, "overview|all|").data;
  assert.equal(all.hom_nay.doanh_thu, 1400);
  assert.equal(all.hom_nay.loi_nhuan_gop, 700);
  assert.equal(all.hom_nay.so_don_hoan_thanh, 3);
  assert.equal(all.hom_qua.doanh_thu, 500);
  assert.equal(all.thang_nay.doanh_thu, 1900);
  assert.equal(all.thang_truoc.doanh_thu, 2000);
  assert.equal(all.thang_nay.tien_thuc_nhap_kho, 600);
  assert.equal(all.thang_nay.tien_dat_hang, 1000);

  const branch = find(chunks, "month|A|2026-12").data;
  assert.equal(branch.doanh_thu, 1500);
  assert.equal(branch.loi_nhuan_gop, 600);
  assert.equal(branch.ty_suat_loi_nhuan_gop_phan_tram, 40);
  assert.equal(branch.so_voi_thang_truoc.thay_doi_doanh_thu_phan_tram, -25);
  assert.equal(find(chunks, "month|all|2026-12").data.theo_chi_nhanh[0].chi_nhanh, "Chi nhánh Quận 1 (Flagship)");

  const open = find(chunks, "imports-open|A|").data;
  assert.equal(open.so_phieu_nhap_mot_phan, 1);
  assert.equal(open.so_phieu_qua_han_giao, 1);
  assert.equal(open.tien_dang_cho_nhan, 400);

  const stock = find(chunks, "inventory|A|").data;
  assert.equal(stock.so_mat_hang_het_hang, 1);
  assert.equal(stock.so_mat_hang_ton_chua_co_gia_von, 1);
  assert.equal(stock.gia_tri_ton_theo_gia_ban, 3200);
  assert.ok(find(chunks, "inventory-list|A|1").embedText.includes("Áo sơ mi SP001"));
  assert.equal(find(chunks, "inventory-list|all|1"), undefined);
});

test("row order from MongoDB never changes a chunk, so unchanged data is not written again", () => {
  const first = buildChunks(facts(), now);
  const shuffled = facts();
  shuffled.salesDaily.reverse();
  shuffled.productSales.reverse();
  // loadFacts sorts the rows; buildChunks must not depend on anything else.
  shuffled.salesDaily.sort((a, b) => (a.day + a.branchId < b.day + b.branchId ? -1 : 1));
  shuffled.productSales.sort((a, b) => (a.month + a.productId + a.branchId < b.month + b.productId + b.branchId ? -1 : 1));
  const sorted = facts();
  sorted.salesDaily.sort((a, b) => (a.day + a.branchId < b.day + b.branchId ? -1 : 1));
  sorted.productSales.sort((a, b) => (a.month + a.productId + a.branchId < b.month + b.productId + b.branchId ? -1 : 1));
  assert.deepEqual(buildChunks(shuffled, now).map((c) => c.hash), buildChunks(sorted, now).map((c) => c.hash));
  assert.equal(planSync(first, buildChunks(facts(), now)).unchanged, first.length);
});

test("a sync creates each chunk once, rewrites changed figures without a new embedding and removes stale chunks", () => {
  const chunks = buildChunks(facts(), now);
  const fresh = planSync([], chunks);
  assert.equal(fresh.create.length, chunks.length);
  assert.equal(fresh.reembed.length + fresh.rewrite.length + fresh.unchanged + fresh.remove.length, 0);

  const same = planSync(chunks, chunks);
  assert.deepEqual([same.create.length, same.reembed.length, same.rewrite.length, same.unchanged, same.remove.length], [0, 0, 0, chunks.length, 0]);

  const changedFacts = facts();
  changedFacts.salesDaily.push(sale("B", "2026-12-20", 250, 50));
  changedFacts.branches.pop(); // branch B was closed
  const next = buildChunks(changedFacts, now);
  const plan = planSync(chunks, next);
  assert.equal(plan.create.length, 0);
  assert.ok(plan.rewrite.some((chunk) => chunk.key === "overview|all|"));
  assert.ok(plan.remove.includes("overview|B|"));
  // Only titles and names are embedded, so a new sale changes no embedding of an existing report.
  assert.ok(!plan.reembed.some((chunk) => chunk.key === "overview|all|" || chunk.key === "daily|all|2026-12"));
  assert.equal(plan.create.length + plan.reembed.length + plan.rewrite.length + plan.unchanged, next.length);

  assert.throws(() => planSync([], [chunks[0], chunks[0]]), /Duplicate chunk key/);
});

test("questions resolve the months, years and topics they name", () => {
  const hints = (text) => questionHints(text, now);
  assert.deepEqual([...hints("Doanh thu tháng 11?").periods], ["2026-11"]);
  assert.deepEqual([...hints("lợi nhuận tháng 3/2025").periods], ["2025-03"]);
  assert.deepEqual([...hints("tháng trước lãi bao nhiêu").periods], ["2026-11"]);
  assert.ok(hints("doanh thu hôm nay").types.has("overview"));
  assert.ok(hints("ngày 15/12 bán được bao nhiêu").types.has("daily"));
  assert.ok(hints("ngày 15/12 bán được bao nhiêu").periods.has("2026-12"));
  assert.ok(hints("năm nay tháng nào cao nhất").periods.has("2026"));
  assert.ok(hints("Sản phẩm nào sắp hết hàng").types.has("inventory"));
  assert.ok(hints("NCC nào nhập nhiều nhất").types.has("suppliers"));
  // Asked in January, "tháng 12" is the December that just ended.
  assert.deepEqual([...questionHints("doanh thu tháng 12", new Date("2027-01-05T03:00:00Z")).periods], ["2026-12"]);
});

test("ranking prefers the named period and scope and always keeps the overview", () => {
  const vector = (x, y) => [x, y, 0];
  const chunk = (type, scope, period, branchName, embedding) => ({ ...makeChunk(type, { id: scope, name: branchName, branch: !!branchName }, period, type, {}), embedding });
  const chunks = [
    chunk("month", "all", "2026-12", "", vector(1, 0)),
    chunk("month", "all", "2026-11", "", vector(0.95, 0.1)),
    chunk("month", "A", "2026-11", "Chi nhánh Quận 1 (Flagship)", vector(0.97, 0.05)),
    chunk("month", "B", "2026-11", "Chi nhánh Quận 3", vector(0.97, 0.05)),
    chunk("overview", "all", "", "", vector(0, 1)),
    chunk("overview", "A", "", "Chi nhánh Quận 1 (Flagship)", vector(0, 1)),
  ];
  const admin = { role: "admin", branchId: null };
  const top = (question, user, limit) => rankChunks(chunks, vector(1, 0), questionHints(question, now), user, limit).map((c) => c.key);

  assert.equal(top("doanh thu tháng 11", admin, 2)[0], "month|all|2026-11");
  assert.equal(top("doanh thu tháng 11 quận 3", admin, 2)[0], "month|B|2026-11");
  assert.ok(top("doanh thu tháng 11", admin, 2).includes("overview|all|"));
  assert.equal(cosine([1, 0], [1, 0]), 1);
  assert.equal(cosine([1, 0], [0, 0]), 0);

  assert.deepEqual(scopeFilter(admin), {});
  assert.deepEqual(scopeFilter({ role: "manager", branchId: "A" }), { scope: { $in: ["A", "public"] } });
});

test("review fixes: supplier groups, slow sellers, distinct products, closed branches, delivery months, unset prices", () => {
  const data = facts();
  data.catalog.set("p3", { name: "Nón", barcode: "SP003", category: "Phụ kiện", active: true });
  for (const product of data.catalog.values()) product.active ??= true;
  data.inventory[0].products.push({ productId: "p3", stock: 4, minStock: 1, salePrice: null, avgCost: 50 });
  data.inventory.push({ branchId: "B", products: [{ productId: "p1", stock: 2, minStock: 1, salePrice: 300, avgCost: 200 }] });
  data.imports.push(
    { ...data.imports[0], _id: "r2", code: "PN002", supplierId: null, supplierName: "Hòa Bình", status: "completed", receivedAmount: 500,
      totalAmount: 500, receivingBatches: [], createdAt: new Date("2026-12-02T03:00:00Z"), listProduct: [{ quantity: 5, receivedQuantity: 5, importPrice: 100 }] },
    { ...data.imports[0], _id: "r3", code: "PN003", supplierId: null, supplierName: "", status: "completed", receivedAmount: 700,
      totalAmount: 700, receivingBatches: [], createdAt: new Date("2026-12-03T03:00:00Z"), listProduct: [{ quantity: 7, receivedQuantity: 7, importPrice: 100 }] },
    // Ordered in September, delivered in October, when the branch sold nothing.
    { ...data.imports[0], _id: "r4", code: "PN004", supplierId: "s1", status: "completed", totalAmount: 300, receivedAmount: 300,
      createdAt: new Date("2026-09-30T03:00:00Z"), listProduct: [{ quantity: 3, receivedQuantity: 3, importPrice: 100 }],
      receivingBatches: [{ receivedAt: new Date("2026-10-02T03:00:00Z"), batchTotalAmount: 300, items: [{ quantity: 3 }] }] },
  );
  data.closedBranches = [{ id: "C", name: "Chi nhánh Gò Vấp" }];
  data.salesDaily.push(sale("C", "2026-12-05", 9000, 4000));
  const chunks = buildChunks(data, now);

  const suppliers = find(chunks, "suppliers|all|").data.theo_nha_cung_cap;
  assert.deepEqual(suppliers.find((row) => row.nha_cung_cap === "Chưa xác định")?.so_phieu_nhap, 2);
  assert.ok(!suppliers.some((row) => row.nha_cung_cap === "Hòa Bình"));

  const slow = find(chunks, "products|A|2026-12").data.ban_cham_nhat;
  assert.deepEqual(slow.map((item) => [item.san_pham, item.so_luong_ban]), [["Quần kaki", 0], ["Nón", 0], ["Áo sơ mi", 3]]);

  const stock = find(chunks, "inventory|all|").data;
  assert.equal(stock.so_mat_hang_dang_kinh_doanh, 3);
  assert.equal(stock.so_dong_ton_kho_theo_chi_nhanh, 4);
  assert.equal(find(chunks, "inventory|A|").data.so_mat_hang_con_ton_chua_dat_gia_ban, 1);
  assert.equal(find(chunks, "inventory-list|A|1").data.san_pham.find((line) => line.ma === "SP003").gia_ban, "chưa đặt giá bán");

  const december = find(chunks, "month|all|2026-12").data;
  const byBranch = december.theo_chi_nhanh.reduce((total, row) => total + row.doanh_thu, 0);
  assert.equal(byBranch, december.doanh_thu);
  assert.equal(december.theo_chi_nhanh[0].chi_nhanh, "Chi nhánh Gò Vấp (đã ngừng hoạt động)");
  assert.equal(find(chunks, "overview|C|"), undefined);

  assert.equal(find(chunks, "month|A|2026-10").data.tien_thuc_nhap_kho, 300);
});

test("follow-up questions and date forms resolve to the intended months", () => {
  const jan = new Date("2027-01-04T03:00:00Z");
  const periods = (text, at = now) => [...questionHints(text, at).periods].sort();
  assert.deepEqual(periods("doanh thu tháng 8, 9 và 10"), ["2026-08", "2026-09", "2026-10"]);
  assert.deepEqual(periods("doanh thu tháng 12/25"), ["2025-12"]);
  assert.deepEqual(periods("ngày 15/12/25 bán bao nhiêu"), ["2025-12"]);
  assert.deepEqual(periods("top sản phẩm tháng 12 năm ngoái"), ["2025", "2025-12"]);
  assert.deepEqual(periods("ngày 28/12 bán được bao nhiêu", jan), ["2026-12"]);
  assert.deepEqual(periods("doanh thu tuần trước", jan), ["2026-12", "2027-01"]);
});
