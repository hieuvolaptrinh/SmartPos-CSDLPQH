import mongoose from "mongoose";
import "dotenv/config";
import { subDays, subHours, subMinutes } from "date-fns";
import { User } from "../models/userModel.js";
import { Branch } from "../models/branchModel.js";
import { Category } from "../models/categoryModel.js";
import { Product } from "../models/productModel.js";
import { BranchProduct } from "../models/branchProductModel.js";
import { Receipt } from "../models/receiptModel.js";

const DATABASE_URI = process.env.MONGO_DB_URI || "mongodb://127.0.0.1:27017";
const DATABASE_NAME = process.env.DATABASE_NAME || "smartpos";

const seedOrders = async () => {
  try {
    console.log("==========================================================");
    console.log("🛒 SMARTPOS: KHỞI TẠO DỮ LIỆU ĐƠN HÀNG (SEED ORDERS)");
    console.log("==========================================================");

    await mongoose.connect(DATABASE_URI, { dbName: DATABASE_NAME });
    console.log(`✅ Kết nối MongoDB thành công: ${DATABASE_NAME}`);

    // 1. Kiểm tra hoặc tạo Chi nhánh
    let branches = await Branch.find({ isDeleted: { $ne: true } });
    if (branches.length === 0) {
      console.log("🏢 Đang tạo chi nhánh mẫu...");
      branches = await Branch.create([
        {
          branchName: "Chi nhánh Quận 1 (Flagship)",
          address: "68 Lê Lợi, Phường Bến Nghé, Quận 1, TP.HCM",
          contactInfo: "028 3822 1111",
        },
        {
          branchName: "Chi nhánh Quận 3",
          address: "240 Cách Mạng Tháng Tám, Quận 3, TP.HCM",
          contactInfo: "028 3931 2222",
        },
        {
          branchName: "Chi nhánh Thủ Đức",
          address: "50 Võ Văn Ngân, TP. Thủ Đức, TP.HCM",
          contactInfo: "028 3720 3333",
        },
      ]);
    }
    console.log(`🏢 Sẵn sàng ${branches.length} chi nhánh: ${branches.map((b) => b.branchName).join(", ")}`);

    // 2. Kiểm tra hoặc tạo Người dùng (để gán createdBy)
    let user = await User.findOne({ role: "admin" });
    if (!user) {
      user = await User.findOne();
    }
    if (!user) {
      console.log("👤 Đang tạo tài khoản admin mẫu...");
      user = await User.create({
        userName: "admin",
        name: "Quản trị viên",
        email: "admin@smartpos.com",
        password: "admin123_hashed",
        role: "admin",
      });
    }

    // 3. Kiểm tra hoặc tạo Danh mục & Sản phẩm
    let products = await Product.find({ status: "active" });
    if (products.length === 0) {
      console.log("📦 Đang tạo danh mục và sản phẩm mẫu...");
      let categories = await Category.find();
      if (categories.length === 0) {
        categories = await Category.create([
          { name: "Áo nam", desc: "Các loại áo sơ mi, áo thun, áo polo nam" },
          { name: "Quần nam", desc: "Quần jean, quần tây, quần short nam" },
          { name: "Phụ kiện", desc: "Thắt lưng, ví da, nón, vớ" },
        ]);
      }

      const sampleProducts = [
        { name: "Áo Thun Cotton Basic Co Giãn", categoryId: categories[0]._id, unit: "cái", currentSalePrice: 189000, barcode: "893500110001" },
        { name: "Áo Polo Pique Thể Thao Cao Cấp", categoryId: categories[0]._id, unit: "cái", currentSalePrice: 289000, barcode: "893500110002" },
        { name: "Áo Sơ Mi Nam Oxford Trắng Dài Tay", categoryId: categories[0]._id, unit: "cái", currentSalePrice: 350000, barcode: "893500110003" },
        { name: "Quần Jean Slimfit Co Giãn Xanh Đậm", categoryId: categories[1]._id, unit: "cái", currentSalePrice: 450000, barcode: "893500110004" },
        { name: "Quần Kaki Chino Trẻ Trung Be", categoryId: categories[1]._id, unit: "cái", currentSalePrice: 380000, barcode: "893500110005" },
        { name: "Quần Short Kaki Co Giãn Mùa Hè", categoryId: categories[1]._id, unit: "cái", currentSalePrice: 220000, barcode: "893500110006" },
        { name: "Ví Da Bò Nam Đứng Khắc Laser", categoryId: categories[2]._id, unit: "cái", currentSalePrice: 320000, barcode: "893500110007" },
        { name: "Thắt Lưng Da Khóa Kim Loại Tự Động", categoryId: categories[2]._id, unit: "cái", currentSalePrice: 280000, barcode: "893500110008" },
        { name: "Áo Khoác Bomber Gió 2 Lớp Chống Nước", categoryId: categories[0]._id, unit: "cái", currentSalePrice: 520000, barcode: "893500110009" },
        { name: "Nón Lưỡi Trai Thêu Chữ Nổi", categoryId: categories[2]._id, unit: "cái", currentSalePrice: 150000, barcode: "893500110010" },
      ];

      products = await Product.create(sampleProducts);

      // Thêm sản phẩm vào kho các chi nhánh
      for (const branch of branches) {
        let bp = await BranchProduct.findOne({ branchId: branch._id });
        if (!bp) bp = new BranchProduct({ branchId: branch._id, products: [] });

        for (const p of products) {
          bp.products.push({
            productId: p._id,
            productCode: `SP-${p.barcode.slice(-4)}`,
            stock: 100,
            minStock: 10,
            salePrice: p.currentSalePrice,
            lastImportPrice: Math.round(p.currentSalePrice * 0.6),
            status: "active",
          });
        }
        await bp.save();
      }
    }
    console.log(`📦 Sẵn sàng ${products.length} sản phẩm bán hàng.`);

    // 4. Sinh đơn hàng
    // Đọc cờ --clean nếu người dùng muốn xóa hết đơn cũ tạo lại từ đầu
    const isClean = process.argv.includes("--clean");
    if (isClean) {
      const deleted = await Receipt.deleteMany({});
      console.log(`🧹 Đã xóa ${deleted.deletedCount} đơn hàng cũ.`);
    }

    // Đếm số đơn hiện tại để tạo mã đơn liên tục
    const currentCount = await Receipt.countDocuments();
    let orderIndex = currentCount + 1;

    // Trọng số sản phẩm: SP bán chạy (Top sellers) được chọn nhiều hơn
    const topSellers = products.slice(0, 4); // Áo thun, Polo, Sơ mi, Quần Jean
    const regularSellers = products.slice(4);

    const paymentMethodsPool = [
      "transfer", "transfer", "transfer", "transfer", "transfer", // 50% chuyển khoản
      "cash", "cash", "cash",                                     // 30% tiền mặt
      "card", "card",                                             // 20% thẻ
    ];

    const branchWeights = [
      branches[0], branches[0], branches[0], // Chi nhánh 1: 50%
      branches[1] || branches[0], branches[1] || branches[0], // Chi nhánh 2: 33%
      branches[2] || branches[0],             // Chi nhánh 3: 17%
    ];

    const receiptsToCreate = [];
    let totalRevenueSum = 0;
    const statsCounter = {
      cash: { count: 0, amount: 0 },
      transfer: { count: 0, amount: 0 },
      card: { count: 0, amount: 0 },
    };

    const createOrder = (orderDate, status = "completed") => {
      const branch = branchWeights[Math.floor(Math.random() * branchWeights.length)];
      const paymentMethod = paymentMethodsPool[Math.floor(Math.random() * paymentMethodsPool.length)];

      // 1 đến 3 món trong 1 đơn
      const itemCount = Math.random() < 0.65 ? 1 : Math.random() < 0.9 ? 2 : 3;
      const orderProducts = [];
      let orderTotal = 0;

      for (let i = 0; i < itemCount; i++) {
        // 70% chọn từ top seller
        const chosenProduct = Math.random() < 0.70
          ? topSellers[Math.floor(Math.random() * topSellers.length)]
          : regularSellers[Math.floor(Math.random() * regularSellers.length)];

        // Tránh trùng sản phẩm trong 1 đơn
        if (!orderProducts.some((p) => p.productId.toString() === chosenProduct._id.toString())) {
          const qty = Math.random() < 0.75 ? 1 : Math.random() < 0.95 ? 2 : 3;
          const price = chosenProduct.currentSalePrice;
          orderTotal += price * qty;

          orderProducts.push({
            productId: chosenProduct._id,
            productName: chosenProduct.name,
            quantity: qty,
            salePrice: price,
          });
        }
      }

      if (orderProducts.length === 0) {
        const fallback = topSellers[0];
        orderProducts.push({
          productId: fallback._id,
          productName: fallback.name,
          quantity: 1,
          salePrice: fallback.currentSalePrice,
        });
        orderTotal = fallback.currentSalePrice;
      }

      const receipt = {
        code: `HD${String(orderIndex++).padStart(6, "0")}`,
        branchId: branch._id,
        createdBy: user._id,
        listProduct: orderProducts,
        totalAmount: orderTotal,
        customerPaid: orderTotal,
        paymentMethod: paymentMethod,
        status: status,
        isError: false,
        createdAt: orderDate,
        updatedAt: orderDate,
      };

      if (status === "completed") {
        totalRevenueSum += orderTotal;
        statsCounter[paymentMethod].count++;
        statsCounter[paymentMethod].amount += orderTotal;
      }

      receiptsToCreate.push(receipt);
    };

    console.log("\n⚡ Đang tạo dữ liệu đơn hàng theo các mốc thời gian...");

    const now = new Date();

    // 1. ĐƠN HÀNG HÔM NAY (15 - 20 đơn rải đều các giờ từ 8h sáng tới hiện tại)
    const todayOrdersCount = 18;
    for (let i = 0; i < todayOrdersCount; i++) {
      const minutesAgo = Math.floor(Math.random() * 540) + 10; // trong 9 tiếng qua
      createOrder(subMinutes(now, minutesAgo));
    }
    console.log(`   ✔️ Hôm nay: Đã tạo ${todayOrdersCount} đơn hàng mới`);

    // 2. ĐƠN HÀNG HÔM QUA (18 - 25 đơn)
    const yesterdayOrdersCount = 22;
    for (let i = 0; i < yesterdayOrdersCount; i++) {
      const hoursAgo = 24 + Math.floor(Math.random() * 12);
      createOrder(subHours(now, hoursAgo));
    }
    console.log(`   ✔️ Hôm qua: Đã tạo ${yesterdayOrdersCount} đơn hàng`);

    // 3. ĐƠN HÀNG TRONG 7 NGÀY QUA (TUẦN NÀY) (~60 đơn)
    const thisWeekCount = 60;
    for (let i = 0; i < thisWeekCount; i++) {
      const daysAgo = 2 + Math.floor(Math.random() * 5); // từ ngày thứ 2 đến ngày thứ 6
      const hoursAgo = daysAgo * 24 + Math.floor(Math.random() * 12) + 8;
      createOrder(subHours(now, hoursAgo));
    }
    console.log(`   ✔️ Tuần này (7 ngày qua): Đã tạo ${thisWeekCount} đơn hàng`);

    // 4. ĐƠN HÀNG TRONG THÁNG NÀY (NGÀY 8 ĐẾN NGÀY 30) (~100 đơn)
    const thisMonthCount = 100;
    for (let i = 0; i < thisMonthCount; i++) {
      const daysAgo = 7 + Math.floor(Math.random() * 23); // ngày thứ 8 đến 30
      const hoursAgo = daysAgo * 24 + Math.floor(Math.random() * 14) + 8;
      createOrder(subHours(now, hoursAgo));
    }
    console.log(`   ✔️ Tháng này (30 ngày qua): Đã tạo ${thisMonthCount} đơn hàng`);

    // 5. ĐƠN HÀNG THÁNG TRƯỚC VÀ TRƯỚC ĐÓ (NGÀY 31 ĐẾN 90) (~70 đơn)
    const pastMonthsCount = 70;
    for (let i = 0; i < pastMonthsCount; i++) {
      const daysAgo = 31 + Math.floor(Math.random() * 60);
      const hoursAgo = daysAgo * 24 + Math.floor(Math.random() * 14) + 8;
      createOrder(subHours(now, hoursAgo));
    }
    console.log(`   ✔️ Tháng trước & 3 tháng qua: Đã tạo ${pastMonthsCount} đơn hàng`);

    // Thêm một vài đơn pending hoặc cancelled để kiểm tra trạng thái
    for (let i = 0; i < 4; i++) {
      createOrder(subHours(now, i * 6 + 2), "pending");
    }
    for (let i = 0; i < 3; i++) {
      createOrder(subHours(now, i * 12 + 5), "cancelled");
    }

    // Lưu vào database
    console.log(`\n💾 Đang ghi ${receiptsToCreate.length} đơn hàng vào Database...`);
    await Receipt.insertMany(receiptsToCreate);

    console.log("\n==========================================================");
    console.log("🎉 TẠO DỮ LIỆU ĐƠN HÀNG THÀNH CÔNG RỰC RỠ!");
    console.log("==========================================================");
    console.log(`📊 Tổng số đơn mới tạo : ${receiptsToCreate.length} đơn hàng`);
    console.log(`💰 Tổng doanh thu sinh ra: ${totalRevenueSum.toLocaleString("vi-VN")} ₫`);
    console.log("\n💳 Phân bổ theo hình thức thanh toán:");
    console.log(`   - Chuyển khoản : ${statsCounter.transfer.count} đơn (${statsCounter.transfer.amount.toLocaleString("vi-VN")} ₫)`);
    console.log(`   - Tiền mặt     : ${statsCounter.cash.count} đơn (${statsCounter.cash.amount.toLocaleString("vi-VN")} ₫)`);
    console.log(`   - Thẻ ngân hàng: ${statsCounter.card.count} đơn (${statsCounter.card.amount.toLocaleString("vi-VN")} ₫)`);
    console.log("\n💡 Bạn có thể mở Dashboard SmartPOS tại trình duyệt để xem ngay số liệu!");
    console.log("==========================================================\n");

    process.exit(0);
  } catch (error) {
    console.error("❌ Lỗi khi khởi tạo đơn hàng:", error);
    process.exit(1);
  }
};

seedOrders();
