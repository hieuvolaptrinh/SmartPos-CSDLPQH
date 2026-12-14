import { Product } from "../models/productModel.js";
import { Category } from "../models/categoryModel.js";
import { BranchProduct } from "../models/branchProductModel.js";
import { cloudinaryService } from "./cloudinaryService.js";
import ApiError from "../utils/apiError.js";

const getPublicIdFromUrl = (url) => {
  try {
    if (!url) return null;
    const splitUrl = url.split("/upload/");
    if (splitUrl.length < 2) return null;
    
    // Get part after /upload/
    let publicIdWithExtension = splitUrl[1];
    
    // Remove version if exists (starts with v and digits followed by /)
    if (publicIdWithExtension.match(/^v\d+\//)) {
      publicIdWithExtension = publicIdWithExtension.replace(/^v\d+\//, "");
    }
    
    // Remove extension
    const publicId = publicIdWithExtension.substring(0, publicIdWithExtension.lastIndexOf("."));
    return publicId;
  } catch (error) {
    console.error("Error extracting publicId from URL:", error);
    return null;
  }
};

const create = async (data) => {
  try {
    let normalizedBarcode = data.barcode?.trim();
    if (normalizedBarcode) {
      const existingProduct = await Product.findProductByBarcode(normalizedBarcode);
      if (existingProduct) {
        throw new ApiError(400, `Mã sản phẩm (Barcode) "${normalizedBarcode}" đã tồn tại`);
      }
    } else {
      normalizedBarcode = await Product.generateNextBarcode();
    }

    // Validate category exists
    await Category.findCategoryById(data.categoryId);
    const product = await Product.createProduct({
      ...data,
      barcode: normalizedBarcode,
    });

    // Spec: Admin creates product -> all active branches see it with stock=0 and salePrice=null
    await BranchProduct.addProductToAllBranches(
      product._id,
      null,
      product.barcode || ""
    );

    return product;
  } catch (error) {
    throw error instanceof ApiError ? error : new Error(error.message || error);
  }
};

const getAll = async (filter = {}) => {
  try {
    return await Product.findAllProducts(filter);
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const getAllPaginated = async (options = {}) => {
  try {
    return await Product.findAllProductsPaginated(options);
      } catch (error) {
    throw new Error(error.message || error);
  }
};

const getNextBarcode = async () => {
  try {
    return await Product.generateNextBarcode();
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const getStats = async () => {
  try {
    return await Product.getProductStats();
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const getCategoryStats = async (branchId = null) => {
  try {
    let matchProductIds = null;
    if (branchId) {
      const { default: mongoose } = await import("mongoose");
      const branchDoc = await BranchProduct.findOne({ branchId: new mongoose.Types.ObjectId(String(branchId)) }).lean();
      matchProductIds = branchDoc?.products?.map((p) => p.productId) || [];
    }

    const pipeline = [];
    if (matchProductIds) {
      pipeline.push({
        $match: { _id: { $in: matchProductIds } },
      });
    }

    pipeline.push(
      {
        $group: {
          _id: "$categoryId",
          count: { $sum: 1 },
        },
      },
      {
        $lookup: {
          from: "categories",
          localField: "_id",
          foreignField: "_id",
          as: "category",
        },
      },
      {
        $unwind: "$category",
      },
      {
        $project: {
          _id: 0,
          categoryId: "$_id",
          categoryName: "$category.name",
          count: 1,
        },
      },
      {
        $sort: { count: -1 },
      },
    );

    const stats = await Product.aggregate(pipeline);
    return stats;
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const getById = async (id, branchId = null) => {
  try {
    if (!id?.trim()) {
      throw new ApiError(400, "Thiếu mã sản phẩm");
    }
    
    const product = await Product.findProductById(id);
    if (!product) {
      throw new ApiError(404, "Không tìm thấy sản phẩm");
    }
    
    // Nếu có branchId, lấy thông tin giá và tồn kho từ BranchProduct
    if (branchId?.trim()) {
      const branchProductInfo = await BranchProduct.getProductInfo(
        branchId,
        product._id,
      );
      return {
        ...(product.toObject ? product.toObject() : product),
        salePrice: branchProductInfo.salePrice || product.currentSalePrice || 0,
        stock: branchProductInfo.stock || 0,
        lastImportPrice: branchProductInfo.lastImportPrice || 0,
        stockLots: branchProductInfo.stockLots || [],
        inventoryValue: branchProductInfo.inventoryValue ?? (branchProductInfo.stock === 0 ? 0 : null),
        costingMethod: "FIFO",
        // Override with branch-specific status
        status: branchProductInfo.status || product.status || "active",
      };
    }
    
    return product;
  } catch (error) {
    throw error instanceof ApiError ? error : new Error(error.message || error);
  }
};

const getByBarcode = async (barcode, branchId = null) => {
  try {
    if (!barcode?.trim()) {
      throw new ApiError(400, "Vui lòng nhập mã vạch");
    }
    
    const product = await Product.findProductByBarcode(barcode);
    if (!product) {
      throw new ApiError(404, "Product not found with this barcode");
    }
    
    // Nếu có branchId, lấy thông tin giá và tồn kho từ BranchProduct
    if (branchId?.trim()) {
      const branchProductInfo = await BranchProduct.getProductInfo(
        branchId,
        product._id,
      );
      return {
        ...(product.toObject ? product.toObject() : product),
        salePrice: branchProductInfo.salePrice || product.currentSalePrice || 0,
        stock: branchProductInfo.stock || 0,
        lastImportPrice: branchProductInfo.lastImportPrice || 0,
        stockLots: branchProductInfo.stockLots || [],
        inventoryValue: branchProductInfo.inventoryValue ?? (branchProductInfo.stock === 0 ? 0 : null),
        costingMethod: "FIFO",
        // Override with branch-specific status
        status: branchProductInfo.status || product.status || "active",
      };
    }
    
    return product;
  } catch (error) {
    throw error instanceof ApiError ? error : new Error(error.message || error);
  }
};

const getByName = async (name, branchId = null, inStockOnly = false, branchOnly = false) => {
  try {
    if (!name?.trim()) {
      throw new ApiError(400, "Vui lòng nhập từ khóa tìm kiếm");
    }
    
    const products = await Product.findProductsByName(name, branchId, inStockOnly, branchOnly);
    
    // Nếu có branchId, lấy thông tin giá và tồn kho từ BranchProduct
    if (branchId?.trim() && products.length > 0) {
      const productsWithPrice = await Promise.all(
        products.map(async (product) => {
          const branchProductInfo = await BranchProduct.getProductInfo(
            branchId,
            product._id,
          );
          return {
            ...(product.toObject ? product.toObject() : product),
            salePrice: branchProductInfo.salePrice || product.currentSalePrice || 0,
            stock: branchProductInfo.stock || 0,
            lastImportPrice: branchProductInfo.lastImportPrice || 0,
            stockLots: branchProductInfo.stockLots || [],
            inventoryValue: branchProductInfo.inventoryValue ?? (branchProductInfo.stock === 0 ? 0 : null),
            costingMethod: "FIFO",
            // Override with branch-specific status
            status: branchProductInfo.status || product.status || "active",
          };
        }),
      );
      return productsWithPrice;
    }
    
    return products;
  } catch (error) {
    throw error instanceof ApiError ? error : new Error(error.message || error);
  }
};

const getByCategory = async (categoryId) => {
  try {
    if (!categoryId || categoryId.trim() === "") {
      throw new ApiError(400, "Thiếu mã danh mục");
    }
    return await Product.findProductsByCategory(categoryId);
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const update = async (id, data) => {
  try {
    // Security: Ensure no one can update pricing fields via product API
    // Pricing should be updated via stock API for branch-specific prices
    if (data.currentSalePrice !== undefined) {
      console.warn(`Warning: Updating currentSalePrice via product API for product ${id}`);
    }

    // Strip out any branch-specific fields that shouldn't be here
    const { branchId, productCode, importPrice, ...cleanData } = data;

    if (cleanData.barcode !== undefined) {
      cleanData.barcode = cleanData.barcode.trim();
      if (!cleanData.barcode) {
        throw new ApiError(400, "Mã sản phẩm (Barcode / ID) không được để trống");
      }
      const existingByBarcode = await Product.findProductByBarcode(cleanData.barcode);
      if (existingByBarcode && existingByBarcode._id.toString() !== id.toString()) {
        throw new ApiError(400, `Mã sản phẩm (Barcode) "${cleanData.barcode}" đã được sử dụng cho sản phẩm khác`);
      }
    }

    // Validate category if updating
    if (cleanData.categoryId) {
      await Category.findCategoryById(cleanData.categoryId);
    }

    // Validate status if provided
    if (cleanData.status && !["active", "inactive"].includes(cleanData.status)) {
      throw new ApiError(400, "Invalid status value. Must be 'active' or 'inactive'");
    }

    // Check if images are being updated
    if (cleanData.images && Array.isArray(cleanData.images)) {
      const oldProduct = await Product.findById(id);
      if (oldProduct && oldProduct.images && oldProduct.images.length > 0) {
        // Find images that were removed (exist in old but not in new)
        const removedImages = oldProduct.images.filter(
          (oldImg) => !cleanData.images.includes(oldImg)
        );
        
        // Delete removed images from Cloudinary
        if (removedImages.length > 0) {
          const publicIds = removedImages
            .map((url) => getPublicIdFromUrl(url))
            .filter((id) => id !== null);
          
          if (publicIds.length > 0) {
            await cloudinaryService.deleteMultipleImages(publicIds);
          }
        }
      }
    }

    // Update product
    const updatedProduct = await Product.updateProduct(id, cleanData);

    // Sync productCode in BranchProduct when barcode (ID) changes
    if (cleanData.barcode !== undefined) {
      await BranchProduct.updateMany(
        { "products.productId": id },
        { $set: { "products.$[elem].productCode": cleanData.barcode } },
        { arrayFilters: [{ "elem.productId": id }] }
      );
    }

    // CRITICAL: If Product.status (global status) is being updated,
    // cascade the change to ALL BranchProduct.status (branch-specific statuses)
    if (cleanData.status !== undefined) {
      console.log(`Cascading Product.status update to all branches for product ${id}: ${cleanData.status}`);
      await BranchProduct.updateMany(
        { "products.productId": id },
        { $set: { "products.$[elem].status": cleanData.status } },
        { arrayFilters: [{ "elem.productId": id }] }
      );
    }

    return updatedProduct;
  } catch (error) {
    throw error instanceof ApiError ? error : new Error(error.message || error);
  }
};

const updateSalePrice = async (id, salePrice) => {
  try {
    if (salePrice < 0) {
      throw new ApiError(400, "Giá bán không được âm");
    }
    return await Product.updateSalePrice(id, salePrice);
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const remove = async (id) => {
  try {
    const product = await Product.findById(id);
    if (!product) {
      throw new ApiError(404, "Không tìm thấy sản phẩm");
    }

    // Check if any branch still has positive stock for this product
    const branchWithStock = await BranchProduct.findOne({
      products: {
        $elemMatch: {
          productId: product._id,
          stock: { $gt: 0 },
        },
      },
    }).lean();

    if (branchWithStock) {
      throw new ApiError(
        400,
        "Không thể xóa sản phẩm đang còn tồn kho tại chi nhánh. Vui lòng xuất/điều chỉnh tồn kho về 0 hoặc ngừng kinh doanh sản phẩm."
      );
    }

    // Referential integrity check: block hard delete if product has any transaction/import/adjustment history
    const { Receipt } = await import("../models/receiptModel.js");
    const { ImportReceipt } = await import("../models/importReceiptModel.js");
    const { StockAdjustment } = await import("../models/stockAdjustmentModel.js");
    const [hasReceipts, hasImports, hasAdjustments] = await Promise.all([
      Receipt.exists({ "listProduct.productId": product._id }),
      ImportReceipt.exists({ "listProduct.productId": product._id }),
      StockAdjustment.exists({ productId: product._id }),
    ]);
    if (hasReceipts || hasImports || hasAdjustments) {
      throw new ApiError(
        400,
        "Không thể xóa sản phẩm đã phát sinh hóa đơn, phiếu nhập hoặc lịch sử kiểm kho. Vui lòng chuyển sản phẩm sang trạng thái Ngừng kinh doanh (Inactive)."
      );
    }

    const deleted = await Product.deleteProduct(id);
    await BranchProduct.removeProductFromAllBranches(id);

    if (product.images && product.images.length > 0) {
      const publicIds = product.images
        .map((url) => getPublicIdFromUrl(url))
        .filter((id) => id !== null);
      
      if (publicIds.length > 0) {
        await cloudinaryService.deleteMultipleImages(publicIds).catch((err) =>
          console.error("Failed to cleanup Cloudinary images:", err)
        );
      }
    }

    return deleted;
  } catch (error) {
    throw error instanceof ApiError ? error : new Error(error.message || error);
  }
};

const removeMany = async (ids) => {
  try {
    if (!Array.isArray(ids) || ids.length === 0) {
      throw new ApiError(400, "Product IDs are required!");
    }

    // Find all products to be deleted to get their images
    const products = await Product.find({ _id: { $in: ids } });
    const productObjectIds = products.map((p) => p._id);

    // Check if any branch still has positive stock for these products
    const branchWithStock = await BranchProduct.findOne({
      products: {
        $elemMatch: {
          productId: { $in: productObjectIds },
          stock: { $gt: 0 },
        },
      },
    }).lean();

    if (branchWithStock) {
      throw new ApiError(
        400,
        "Không thể xóa sản phẩm đang còn tồn kho tại chi nhánh. Vui lòng điều chỉnh tồn kho về 0 hoặc chuyển trạng thái ngừng bán."
      );
    }

    // Referential integrity check for bulk delete
    const { Receipt } = await import("../models/receiptModel.js");
    const { ImportReceipt } = await import("../models/importReceiptModel.js");
    const { StockAdjustment } = await import("../models/stockAdjustmentModel.js");
    const [hasReceipts, hasImports, hasAdjustments] = await Promise.all([
      Receipt.exists({ "listProduct.productId": { $in: productObjectIds } }),
      ImportReceipt.exists({ "listProduct.productId": { $in: productObjectIds } }),
      StockAdjustment.exists({ productId: { $in: productObjectIds } }),
    ]);
    if (hasReceipts || hasImports || hasAdjustments) {
      throw new ApiError(
        400,
        "Không thể xóa hàng loạt vì có sản phẩm đã phát sinh hóa đơn, phiếu nhập hoặc lịch sử kiểm kho. Vui lòng chuyển trạng thái Ngừng kinh doanh (Inactive)."
      );
    }
    
    // Collect all image URLs from all products
    const allImageUrls = products
      .filter(p => p.images && p.images.length > 0)
      .flatMap(p => p.images);
    
    // Extract public IDs and delete from Cloudinary
    if (allImageUrls.length > 0) {
      const publicIds = allImageUrls
        .map((url) => getPublicIdFromUrl(url))
        .filter((id) => id !== null);
      
      if (publicIds.length > 0) {
        await cloudinaryService.deleteMultipleImages(publicIds);
      }
    }

    const result = await Product.deleteManyProducts(ids);
    await BranchProduct.updateMany(
      {},
      { $pull: { products: { productId: { $in: productObjectIds } } } }
    );
    return result;
  } catch (error) {
    throw error instanceof ApiError ? error : new Error(error.message || error);
  }
};

export const productService = {
  create,
  getAll,
  getAllPaginated,
  getNextBarcode,
  getStats,
  getCategoryStats,
  getById,
  getByBarcode,
  getByName,
  getByCategory,
  update,
  updateSalePrice,
  remove,
  removeMany,
};
