import mongoose from "mongoose";
import "dotenv/config";
import { subDays, subHours, subMinutes, startOfDay, endOfDay } from "date-fns";
import { User } from "../models/userModel.js";
import { Branch } from "../models/branchModel.js";
import { Category } from "../models/categoryModel.js";
import { Product } from "../models/productModel.js";
import { BranchProduct } from "../models/branchProductModel.js";
import { ImportReceipt } from "../models/importReceiptModel.js";
import { Receipt } from "../models/receiptModel.js";

const DATABASE_URI = process.env.MONGO_DB_URI || "mongodb://localhost:27017";
const DATABASE_NAME = process.env.DATABASE_NAME || "smartpos";

const seedDemoData = async () => {
  try {
    console.log("==================================================");
    console.log("🚀 BẮT ĐẦU TẠO DỮ LIỆU DEMO TOÀN DIỆN CHO SMARTPOS");
    console.log("==================================================");

    await mongoose.connect(DATABASE_URI, { dbName: DATABASE_NAME });
    console.log("✅ Kết nối MongoDB thành công:", DATABASE_NAME);

    // ==========================================================
    // 1. TẠO CHI NHÁNH (3 CHI NHÁNH)
    // ==========================================================
    console.log("\n🏢 1. Đang khởi tạo chi nhánh...");
    const branchesData = [
      {
        branchName: "Chi nhánh Quận 1 (Flagship)",
        address: "68 Lê Lợi, Phường Bến Nghé, Quận 1, TP.HCM",
        contactInfo: "028 3822 1111",
      },
      {
        branchName: "Chi nhánh Quận 3",
        address: "240 Cách Mạng Tháng Tám, Phường 10, Quận 3, TP.HCM",
        contactInfo: "028 3931 2222",
      },
      {
        branchName: "Chi nhánh TP. Thủ Đức",
        address: "50 Võ Văn Ngân, Phường Linh Chiểu, TP. Thủ Đức, TP.HCM",
        contactInfo: "028 3720 3333",
      },
    ];

    const branches = [];
    for (const b of branchesData) {
      let branch = await Branch.findOne({ branchName: b.branchName });
      if (!branch) {
        branch = await Branch.create(b);
      }
      branches.push(branch);
    }
    console.log(`✅ Đã sẵn sàng ${branches.length} chi nhánh:`);
    branches.forEach((b, i) => console.log(`   ${i + 1}. ${b.branchName} (${b._id})`));

    // ==========================================================
    // 2. TẠO TÀI KHOẢN NGƯỜI DÙNG (ADMIN, MANAGERS, STAFF)
    // ==========================================================
    console.log("\n👤 2. Đang khởi tạo tài khoản người dùng...");
    const usersData = [
      {
        userName: "admin",
        name: "Quản Trị Viên Hệ Thống",
        email: "admin@smartpos.com",
        password: "admin123",
        role: "admin",
        branchId: null,
      },
      {
        userName: "manager_q1",
        name: "Nguyễn Văn Quản Lý (Q1)",
        email: "manager_q1@smartpos.com",
        password: "manager123",
        role: "manager",
        branchId: branches[0]._id,
      },
      {
        userName: "manager_q3",
        name: "Trần Thị Trưởng Chi Nhánh (Q3)",
        email: "manager_q3@smartpos.com",
        password: "manager123",
        role: "manager",
        branchId: branches[1]._id,
      },
      {
        userName: "staff_q1",
        name: "Lê Thu Ngân (Q1)",
        email: "staff_q1@smartpos.com",
        password: "staff123",
        role: "staff",
        branchId: branches[0]._id,
      },
    ];

    const users = [];
    for (const u of usersData) {
      let user = await User.findOne({ userName: u.userName });
      if (!user) {
        user = await User.create({
          ...u,
          isActive: true,
        });
      } else {
        user.branchId = u.branchId;
        user.role = u.role;
        user.name = u.name;
        await user.save();
      }
      users.push(user);
    }
    console.log("✅ Đã sẵn sàng các tài khoản đăng nhập demo:");
    console.log("   • Admin:       admin / admin123        (Toàn quyền xem tất cả chi nhánh)");
    console.log("   • Manager Q1:  manager_q1 / manager123 (Chỉ xem số liệu Chi nhánh Quận 1)");
    console.log("   • Manager Q3:  manager_q3 / manager123 (Chỉ xem số liệu Chi nhánh Quận 3)");
    console.log("   • Staff Q1:    staff_q1 / staff123     (Nhân viên bán hàng Quận 1)");

    const adminUser = users[0];

    // ==========================================================
    // 3. TẠO DANH MỤC SẢN PHẨM (5 DANH MỤC CHUẨN)
    // ==========================================================
    console.log("\n🏷️ 3. Đang khởi tạo danh mục sản phẩm...");
    const categoriesData = [
      { name: "Áo sơ mi & Công sở", description: "Áo sơ mi dài tay, ngắn tay thời trang công sở" },
      { name: "Áo thun & Polo", description: "Áo thun cotton, polo basic, oversize năng động" },
      { name: "Quần jean & Kaki", description: "Quần dài jean, kaki chino, quần short dạo phố" },
      { name: "Áo khoác & Blazer", description: "Blazer nam, áo khoác bomber, áo gió dù cao cấp" },
      { name: "Phụ kiện thời trang", description: "Thắt lưng da, ví da, nón và phụ kiện nam" },
    ];

    const categories = [];
    for (const c of categoriesData) {
      let cat = await Category.findOne({ name: c.name });
      if (!cat) {
        cat = await Category.create(c);
      }
      categories.push(cat);
    }
    console.log(`✅ Đã sẵn sàng ${categories.length} danh mục thời trang.`);

    // ==========================================================
    // 4. TẠO 15 SẢN PHẨM MẪU VỚI GIÁ BÁN & MÃ VẠCH THỰC TẾ
    // ==========================================================
    console.log("\n📦 4. Đang khởi tạo 15 sản phẩm mẫu...");
    const productsData = [
      // Nhóm 1: Áo sơ mi & Công sở
      {
        categoryId: categories[0]._id,
        name: "Áo sơ mi Oxford Slimfit",
        desc: "Chất liệu cotton Oxford cao cấp, đứng form, chống nhăn",
        barcode: "SP001",
        unit: "cái",
        currentSalePrice: 350000,
        images: ["https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=500"],
      },
      {
        categoryId: categories[0]._id,
        name: "Áo sơ mi Lụa Công Sở",
        desc: "Vải lụa tuyết mềm mát, thoáng khí cho dân văn phòng",
        barcode: "SP002",
        unit: "cái",
        currentSalePrice: 420000,
        images: ["https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?w=500"],
      },
      {
        categoryId: categories[0]._id,
        name: "Áo sơ mi Cuban Cổ Vest",
        desc: "Phong cách retro cổ điển, tay ngắn dạo phố mùa hè",
        barcode: "SP003",
        unit: "cái",
        currentSalePrice: 290000,
        images: ["https://images.unsplash.com/photo-1620012253295-c15c429f66bf?w=500"],
      },

      // Nhóm 2: Áo thun & Polo
      {
        categoryId: categories[1]._id,
        name: "Áo thun Cotton Compact 100%",
        desc: "Sợi cotton chải kỹ không xù lông, thấm hút mồ hôi tối đa",
        barcode: "SP004",
        unit: "cái",
        currentSalePrice: 220000,
        images: ["https://images.unsplash.com/photo-1521572267360-ee0c2909d518?w=500"],
      },
      {
        categoryId: categories[1]._id,
        name: "Áo Polo Pique Thể Thao",
        desc: "Form regular fit lịch sự, dệt tổ ong thoáng mát",
        barcode: "SP005",
        unit: "cái",
        currentSalePrice: 280000,
        images: ["https://images.unsplash.com/photo-1586363104862-3a5e2ab60d99?w=500"],
      },
      {
        categoryId: categories[1]._id,
        name: "Áo thun Oversize Graphic",
        desc: "Thiết kế streetwear trẻ trung, in decal phản quang",
        barcode: "SP006",
        unit: "cái",
        currentSalePrice: 190000,
        images: ["https://images.unsplash.com/photo-1503342217505-b0a15ec3261c?w=500"],
      },

      // Nhóm 3: Quần jean & Kaki
      {
        categoryId: categories[2]._id,
        name: "Quần Jean Regular Fit Classic",
        desc: "Vải denim 12oz co giãn nhẹ, wash màu tự nhiên",
        barcode: "SP007",
        unit: "cái",
        currentSalePrice: 450000,
        images: ["https://images.unsplash.com/photo-1542272604-780c96856592?w=500"],
      },
      {
        categoryId: categories[2]._id,
        name: "Quần Kaki Chino Co Giãn",
        desc: "Form ôm vừa vặn, lịch sự khi đi làm và thoải mái khi đi chơi",
        barcode: "SP008",
        unit: "cái",
        currentSalePrice: 390000,
        images: ["https://images.unsplash.com/photo-1473966968600-fa801b869a1a?w=500"],
      },
      {
        categoryId: categories[2]._id,
        name: "Quần Short Kaki Dạo Phố",
        desc: "Chiều dài ngang gối, chất vải kaki mềm thấm hút",
        barcode: "SP009",
        unit: "cái",
        currentSalePrice: 260000,
        images: ["https://images.unsplash.com/photo-1591195853828-11db59a44f6b?w=500"],
      },

      // Nhóm 4: Áo khoác & Blazer
      {
        categoryId: categories[3]._id,
        name: "Áo Blazer Nam Hiện Đại",
        desc: "Thiết kế 1 hàng cúc trẻ trung, lớp lót lụa cao cấp",
        barcode: "SP010",
        unit: "cái",
        currentSalePrice: 850000,
        images: ["https://images.unsplash.com/photo-1507679799987-c73779587ccf?w=500"],
      },
      {
        categoryId: categories[3]._id,
        name: "Áo khoác Bomber Dù 2 Lớp",
        desc: "Chống gió cản nước nhẹ, bo chun cổ và tay thể thao",
        barcode: "SP011",
        unit: "cái",
        currentSalePrice: 490000,
        images: ["https://images.unsplash.com/photo-1551028719-00167b16eac5?w=500"],
      },
      {
        categoryId: categories[3]._id,
        name: "Áo khoác Denim Vintage",
        desc: "Vải jeans dày dặn, mài xước nhẹ phong cách bụi bặm",
        barcode: "SP012",
        unit: "cái",
        currentSalePrice: 550000,
        images: ["https://images.unsplash.com/photo-1576995853123-5a10305d93c0?w=500"],
      },

      // Nhóm 5: Phụ kiện thời trang
      {
        categoryId: categories[4]._id,
        name: "Thắt lưng Da Bò Cao Cấp",
        desc: "Mặt khoá kim loại nguyên khối không gỉ, da bò thật 100%",
        barcode: "SP013",
        unit: "cái",
        currentSalePrice: 250000,
        images: ["https://images.unsplash.com/photo-1624222247344-550fb60583dc?w=500"],
      },
      {
        categoryId: categories[4]._id,
        name: "Ví da Nam Mini Cầm Tay",
        desc: "Nhiều ngăn đựng thẻ tiện dụng, tích hợp công nghệ chống quét RFID",
        barcode: "SP014",
        unit: "cái",
        currentSalePrice: 220000,
        images: ["https://images.unsplash.com/photo-1627123424574-724758594e93?w=500"],
      },
      {
        categoryId: categories[4]._id,
        name: "Nón Lưỡi Trai Thêu Nổi",
        desc: "Khóa cài kim loại tùy chỉnh kích cỡ, vải kaki dày giữ form",
        barcode: "SP015",
        unit: "cái",
        currentSalePrice: 150000,
        images: ["https://images.unsplash.com/photo-1588850561407-ed78c282e89b?w=500"],
      },
    ];

    // Xóa các sản phẩm & danh mục rác cũ trong DB trước đây (như 'dd', 'Áo Polo Nam Classic'...)
    await Product.deleteMany({ barcode: { $nin: productsData.map((p) => p.barcode) } });
    await Category.deleteMany({ name: { $nin: categoriesData.map((c) => c.name) } });

    const products = [];
    for (const p of productsData) {
      let prod = await Product.findOne({ barcode: p.barcode });
      if (!prod) {
        prod = await Product.create({
          ...p,
          status: "active",
        });
      } else {
        prod.currentSalePrice = p.currentSalePrice;
        prod.name = p.name;
        prod.categoryId = p.categoryId;
        await prod.save();
      }
      products.push(prod);
    }
    console.log(`✅ Đã sẵn sàng ${products.length} sản phẩm đầy đủ thông tin.`);

    // ==========================================================
    // 5. CẬP NHẬT TỒN KHO TỪNG CHI NHÁNH (BRANCH PRODUCT)
    // ==========================================================
    console.log("\n🏪 5. Đang cập nhật kho hàng cho từng chi nhánh...");
    for (const branch of branches) {
      let branchStock = await BranchProduct.findOne({ branchId: branch._id });
      const productsStockList = products.map((prod, idx) => ({
        productId: prod._id,
        productCode: prod.barcode,
        stock: 50 + (idx * 5) % 80, // Tồn kho từ 50 đến 130 sản phẩm
        minStock: 10,
        salePrice: prod.currentSalePrice,
        lastImportPrice: Math.round(prod.currentSalePrice * 0.55),
        status: "active",
      }));

      if (!branchStock) {
        await BranchProduct.create({
          branchId: branch._id,
          products: productsStockList,
        });
      } else {
        branchStock.products = productsStockList;
        await branchStock.save();
      }
    }
    console.log("✅ Tồn kho đã được đồng bộ đầy đủ cho cả 3 chi nhánh.");

    // ==========================================================
    // 6. KHỞI TẠO PHIẾU NHẬP HÀNG (IMPORT RECEIPTS)
    // ==========================================================
    console.log("\n📥 6. Đang khởi tạo phiếu nhập hàng (để hiển thị KPI chi phí nhập)...");
    // Xóa phiếu nhập cũ để tái tạo dữ liệu chuẩn xác
    await ImportReceipt.deleteMany({});

    const suppliers = [
      "Tổng Công Ty Dệt May Việt Nam (Vinatex)",
      "Công Ty Cổ Phần May Nhà Bè",
      "Xưởng May Thời Trang Nam Sài Gòn",
      "Tổng Kho Phụ Kiện Thời Trang Á Châu",
    ];

    const importReceiptsToCreate = [];
    // Tạo 12 phiếu nhập hàng rải đều trong 3 tháng qua
    for (let i = 0; i < 12; i++) {
      const daysAgo = Math.floor(i * 7 + Math.random() * 3); // Cách nhau mỗi tuần
      const receiptDate = subDays(new Date(), daysAgo);
      const branch = branches[i % branches.length];
      const supplier = suppliers[i % suppliers.length];

      // Chọn ngẫu nhiên 3 - 5 sản phẩm nhập
      const selectedProducts = products.slice((i * 2) % 10, ((i * 2) % 10) + 4);
      let totalAmount = 0;
      const listProduct = selectedProducts.map((p) => {
        const qty = 30 + Math.floor(Math.random() * 40);
        const importPrice = Math.round(p.currentSalePrice * 0.55);
        const subtotal = qty * importPrice;
        totalAmount += subtotal;
        return {
          productId: p._id,
          barcode: p.barcode,
          productName: p.name,
          quantity: qty,
          importPrice,
          subtotal,
        };
      });

      importReceiptsToCreate.push({
        code: `PN-2026-${String(i + 1).padStart(4, "0")}`,
        barcode: `8938000${String(i + 1).padStart(5, "0")}`,
        branchId: branch._id,
        supplierName: supplier,
        createdBy: adminUser._id,
        listProduct,
        totalAmount,
        status: "completed",
        isError: false,
        note: `Phiếu nhập hàng định kỳ tuần #${12 - i}`,
        createdAt: receiptDate,
        updatedAt: receiptDate,
      });
    }

    await ImportReceipt.insertMany(importReceiptsToCreate);
    console.log(`✅ Đã tạo ${importReceiptsToCreate.length} phiếu nhập hàng thành công.`);

    // ==========================================================
    // 7. KHỞI TẠO HÓA ĐƠN BÁN LẺ (RECEIPTS) ĐA DẠNG CHO DASHBOARD
    // ==========================================================
    console.log("\n🧾 7. Đang tạo bộ dữ liệu 180+ hóa đơn bán lẻ qua các mốc thời gian...");
    // Xóa hóa đơn cũ để tính toán số liệu khớp 100%
    await Receipt.deleteMany({});

    const receiptsToCreate = [];
    let receiptCounter = 1;

    // Trọng số bán của các sản phẩm (mô phỏng bán chạy vs bán chậm thực tế)
    // SP004 (Áo thun), SP005 (Polo), SP007 (Quần Jean), SP001 (Sơ mi Oxford) bán nhiều nhất
    // SP010 (Blazer), SP015 (Nón), SP014 (Ví) bán ít nhất
    const bestSellers = [products[3], products[4], products[6], products[0], products[7]];
    const midSellers = [products[1], products[2], products[5], products[8], products[10], products[11], products[12]];
    const slowSellers = [products[9], products[13], products[14]];

    const paymentMethodsPool = [
      "transfer", "transfer", "transfer", "transfer", "transfer", // 50% chuyển khoản
      "cash", "cash", "cash",                                     // 30% tiền mặt
      "card", "card",                                             // 20% thẻ
    ];

    const branchWeights = [
      branches[0], branches[0], branches[0], // Chi nhánh Q1: 50%
      branches[1], branches[1],               // Chi nhánh Q3: 33%
      branches[2],                            // Chi nhánh Thủ Đức: 17%
    ];

    const generateSingleReceipt = (createdAtDate) => {
      const branch = branchWeights[Math.floor(Math.random() * branchWeights.length)];
      const paymentMethod = paymentMethodsPool[Math.floor(Math.random() * paymentMethodsPool.length)];

      // Chọn 1 đến 3 mặt hàng cho 1 đơn hàng
      const itemCount = Math.random() < 0.6 ? 1 : Math.random() < 0.85 ? 2 : 3;
      const orderProducts = [];
      let totalAmount = 0;

      for (let i = 0; i < itemCount; i++) {
        // Tỷ lệ chọn: 65% từ best sellers, 23% từ mid sellers, 12% từ slow sellers
        let chosenProd;
        const rand = Math.random();
        if (rand < 0.65) {
          chosenProd = bestSellers[Math.floor(Math.random() * bestSellers.length)];
        } else if (rand < 0.88) {
          chosenProd = midSellers[Math.floor(Math.random() * midSellers.length)];
        } else {
          chosenProd = slowSellers[Math.floor(Math.random() * slowSellers.length)];
        }

        // Tránh trùng sản phẩm trong 1 hóa đơn
        if (orderProducts.some((p) => String(p.productId) === String(chosenProd._id))) {
          continue;
        }

        const qty = Math.random() < 0.75 ? 1 : Math.random() < 0.92 ? 2 : 3;
        const salePrice = chosenProd.currentSalePrice;
        totalAmount += qty * salePrice;

        orderProducts.push({
          productId: chosenProd._id,
          productName: chosenProd.name,
          quantity: qty,
          salePrice,
        });
      }

      if (orderProducts.length === 0) {
        const fallback = bestSellers[0];
        orderProducts.push({
          productId: fallback._id,
          productName: fallback.name,
          quantity: 1,
          salePrice: fallback.currentSalePrice,
        });
        totalAmount = fallback.currentSalePrice;
      }

      const receipt = {
        code: `HD2610-${String(receiptCounter++).padStart(5, "0")}`,
        branchId: branch._id,
        createdBy: adminUser._id,
        listProduct: orderProducts,
        totalAmount,
        customerPaid: totalAmount,
        paymentMethod,
        status: "completed",
        createdAt: createdAtDate,
        updatedAt: createdAtDate,
      };

      return receipt;
    };

    // 7.1. HÓA ĐƠN HÔM NAY (10 đơn hàng rải đều các khung giờ)
    const now = new Date();
    for (let h = 8; h <= 19; h += 1.2) {
      const orderTime = subMinutes(now, Math.floor((20 - h) * 45));
      receiptsToCreate.push(generateSingleReceipt(orderTime));
    }

    // 7.2. HÓA ĐƠN TRONG 7 NGÀY QUA (TUẦN NÀY) (~35 đơn hàng)
    for (let day = 1; day <= 6; day++) {
      const dayOrdersCount = 5 + Math.floor(Math.random() * 4);
      for (let o = 0; o < dayOrdersCount; o++) {
        const orderTime = subMinutes(subDays(now, day), Math.floor(Math.random() * 600));
        receiptsToCreate.push(generateSingleReceipt(orderTime));
      }
    }

    // 7.3. HÓA ĐƠN TỪ ĐẦU THÁNG ĐẾN NAY (~70 đơn hàng)
    for (let day = 7; day <= 28; day++) {
      const dayOrdersCount = 3 + Math.floor(Math.random() * 4);
      for (let o = 0; o < dayOrdersCount; o++) {
        const orderTime = subMinutes(subDays(now, day), Math.floor(Math.random() * 700));
        receiptsToCreate.push(generateSingleReceipt(orderTime));
      }
    }

    // 7.4. HÓA ĐƠN 2 THÁNG TRƯỚC (CHO FILTER 3 THÁNG & NĂM NAY) (~70 đơn hàng)
    for (let day = 30; day <= 85; day += 2) {
      const dayOrdersCount = 2 + Math.floor(Math.random() * 3);
      for (let o = 0; o < dayOrdersCount; o++) {
        const orderTime = subMinutes(subDays(now, day), Math.floor(Math.random() * 700));
        receiptsToCreate.push(generateSingleReceipt(orderTime));
      }
    }

    await Receipt.insertMany(receiptsToCreate);
    console.log(`✅ Đã tạo thành công ${receiptsToCreate.length} hóa đơn bán lẻ!`);

    // ==========================================================
    // 8. TỔNG KẾT & THỐNG KÊ NHANH
    // ==========================================================
    const totalRev = receiptsToCreate.reduce((sum, r) => sum + r.totalAmount, 0);
    const countCash = receiptsToCreate.filter((r) => r.paymentMethod === "cash").length;
    const countTransfer = receiptsToCreate.filter((r) => r.paymentMethod === "transfer").length;
    const countCard = receiptsToCreate.filter((r) => r.paymentMethod === "card").length;

    console.log("\n==================================================");
    console.log("🎉 TẠO DỮ LIỆU DEMO THÀNH CÔNG RỰC RỠ!");
    console.log("==================================================");
    console.log(`📊 Tổng số hóa đơn:      ${receiptsToCreate.length} đơn`);
    console.log(`💰 Tổng doanh thu tạo:   ${new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(totalRev)}`);
    console.log(`💳 Phân bổ thanh toán:`);
    console.log(`   • Chuyển khoản (Xanh dương): ${countTransfer} đơn (${((countTransfer / receiptsToCreate.length) * 100).toFixed(1)}%)`);
    console.log(`   • Tiền mặt     (Xanh lá):    ${countCash} đơn (${((countCash / receiptsToCreate.length) * 100).toFixed(1)}%)`);
    console.log(`   • Thẻ          (Tím):        ${countCard} đơn (${((countCard / receiptsToCreate.length) * 100).toFixed(1)}%)`);
    console.log("==================================================");
    console.log("👉 Giờ bạn có thể mở http://localhost:3000/trang-quan-ly và tận hưởng Dashboard demo cực đẹp!");

    process.exit(0);
  } catch (error) {
    console.error("❌ Lỗi trong quá trình tạo dữ liệu demo:", error);
    process.exit(1);
  }
};

seedDemoData();
