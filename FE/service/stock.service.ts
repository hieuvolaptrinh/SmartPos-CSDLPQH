import { apiGet, apiPatch, apiPost, apiPut, apiDelete } from "./api.service";
import { ApiResponse } from "./api.config";

export interface BranchProduct {
  _id: string;
  branchId: any; // Populated object or string
  productId: any; // Populated object or string
  productCode?: string; // Mã sản phẩm tùy chỉnh theo chi nhánh
  stock: number;
  minStock: number;
  salePrice: number | null; // Giá bán theo chi nhánh (null nếu chưa đặt giá)
  avgCost?: number; // Giá vốn bình quân theo chi nhánh
  lastImportPrice?: number; // Giá nhập gần nhất
  status?: "active" | "inactive"; // Trạng thái bán tại chi nhánh
  note?: string | null; // Ghi chú cho sản phẩm
  branchCount?: number; // Only for aggregated view
  isAggregated?: boolean; // Flag for aggregated data
  hasStockRecord?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StockAvailability {
  available: boolean;
  currentStock?: number;
  requestedQuantity?: number;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface StockListResponse {
  data: BranchProduct[];
  pagination: Pagination;
}

export interface StockQueryParams {
  search?: string;
  page?: number;
  limit?: number;
  lowStockOnly?: boolean;
}

export interface BranchProductStats {
  totalItems: number;
  totalQuantity: number;
  lowStockCount: number;
}

export type AdjustmentReason =
  | "stocktake"
  | "damaged"
  | "lost"
  | "expired"
  | "sample"
  | "other";

export interface StockAdjustment {
  sourceReceiptCode?: string;
  _id: string;
  branchId: { _id: string; branchName: string } | string;
  productId: { _id: string; name: string; barcode?: string; unit?: string } | string;
  productName: string;
  productCode: string;
  previousStock: number;
  newStock: number;
  difference: number;
  reason: AdjustmentReason;
  note: string;
  adjustedBy: { _id: string; userName: string; name?: string } | string;
  createdAt: string;
}

export interface StockAdjustmentQueryParams {
  branchId?: string;
  productId?: string;
  reason?: AdjustmentReason | "";
  search?: string;
  page?: number;
  limit?: number;
}

export type StockMovementType = "import" | "sale" | "return" | "adjustment";

export interface StockMovement {
  _id: string;
  branchId: { _id: string; branchName: string } | string;
  productId: { _id: string; name: string; barcode?: string; unit?: string } | string;
  productName: string;
  productCode: string;
  type: StockMovementType;
  qty: number;
  previousStock?: number | null;
  newStock?: number | null;
  unitCost?: number | null;
  refId?: string | null;
  refCode?: string;
  note?: string;
  createdBy: { _id: string; userName: string; name?: string } | string;
  createdAt: string;
}

export interface PriceHistoryItem {
  _id: string;
  branchId: { _id: string; branchName: string } | string;
  productId: { _id: string; name: string; barcode?: string; unit?: string } | string;
  productName: string;
  productCode: string;
  oldPrice: number | null;
  newPrice: number;
  avgCostAtChange?: number | null;
  isBelowCost?: boolean;
  changedBy: { _id: string; userName: string; name?: string } | string;
  changedAt: string;
  createdAt: string;
}

const stockService = {
  /**
   * Get all stock with pagination and search
   * GET /api/v1/stock
   */
  getAll: async (
    params?: StockQueryParams,
  ): Promise<ApiResponse<BranchProduct[]> & { pagination?: Pagination }> => {
    const searchParams = new URLSearchParams();
    if (params?.search) searchParams.append("search", params.search);
    if (params?.page) searchParams.append("page", params.page.toString());
    if (params?.limit) searchParams.append("limit", params.limit.toString());
    if (params?.lowStockOnly) searchParams.append("lowStockOnly", "true");

    const query = searchParams.toString();
    return apiGet<BranchProduct[]>(`/stock${query ? `?${query}` : ""}`);
  },

  /**
   * Get aggregated stock by product (sum across all branches)
   * Only for admin when viewing "All branches"
   * GET /api/v1/stock/aggregated
   */
  getAggregatedByProduct: async (
    params?: StockQueryParams,
  ): Promise<ApiResponse<BranchProduct[]> & { pagination?: Pagination }> => {
    const searchParams = new URLSearchParams();
    if (params?.search) searchParams.append("search", params.search);
    if (params?.page) searchParams.append("page", params.page.toString());
    if (params?.limit) searchParams.append("limit", params.limit.toString());
    if (params?.lowStockOnly) searchParams.append("lowStockOnly", "true");

    const query = searchParams.toString();
    return apiGet<BranchProduct[]>(
      `/stock/aggregated${query ? `?${query}` : ""}`,
    );
  },

  /**
   * Get stock stats
   * GET /api/v1/stock/stats?branchId=xxx
   */
  getStats: async (
    branchId?: string,
  ): Promise<ApiResponse<BranchProductStats>> => {
    const queryParams = new URLSearchParams();
    if (branchId) queryParams.append("branchId", branchId);
    return apiGet<BranchProductStats>(`/stock/stats?${queryParams.toString()}`);
  },

  /**
   * Create stock report (Bulk)
   * POST /api/v1/stock
   */
  create: async (data: {
    branchId?: string;
    items: { productId: string; stock: number; minStock?: number }[];
  }): Promise<ApiResponse<BranchProduct>> => {
    return apiPost<BranchProduct>("/stock", data);
  },

  /**
   * Create product with stock for specific branch (Admin only)
   * Creates a new product and adds it to a specific branch's stock
   * POST /api/v1/stock/with-product
   */
  createProductWithStock: async (data: {
    // Product fields
    name: string;
    barcode?: string;
    categoryId: string;
    unit: string;
    currentSalePrice?: number;
    status?: "active" | "inactive";
    desc?: string;
    note?: string;
    images?: string[];
    // Branch stock fields
    branchId: string;
    productCode?: string;
    salePrice: number;
    importPrice?: number;
    minStock?: number;
    stock?: number; // Initial stock quantity
  }): Promise<ApiResponse<{ product: any; branchProduct: BranchProduct }>> => {
    return apiPost<{ product: any; branchProduct: BranchProduct }>(
      "/stock/with-product",
      data,
    );
  },

  /**
   * Delete stock
   * DELETE /api/v1/stock/:id
   */
  delete: async (id: string): Promise<ApiResponse> => {
    return apiDelete(`/stock/${id}`);
  },

  /**
   * Update stock record (full update)
   * PUT /api/v1/stock/:id
   */
  update: async (
    id: string,
    data: {
      stock?: number;
      minStock?: number;
      salePrice?: number;
      lastImportPrice?: number;
      productCode?: string;
      note?: string;
      branchId?: string;
      adjustmentReason?: AdjustmentReason;
      adjustmentNote?: string;
      expectedStock?: number;
      sourceReceiptCode?: string;
    },
  ): Promise<ApiResponse<BranchProduct>> => {
    return apiPut<BranchProduct>(`/stock/${id}`, data);
  },

  /**
   * Lấy lịch sử kiểm kho / điều chỉnh tồn kho
   * GET /api/v1/stock/adjustments
   */
  getAdjustments: async (
    params?: StockAdjustmentQueryParams,
  ): Promise<ApiResponse<StockAdjustment[]> & { pagination?: Pagination }> => {
    const searchParams = new URLSearchParams();
    if (params?.branchId) searchParams.append("branchId", params.branchId);
    if (params?.productId) searchParams.append("productId", params.productId);
    if (params?.reason) searchParams.append("reason", params.reason);
    if (params?.search) searchParams.append("search", params.search);
    if (params?.page) searchParams.append("page", params.page.toString());
    if (params?.limit) searchParams.append("limit", params.limit.toString());

    const query = searchParams.toString();
    return apiGet<StockAdjustment[]>(
      `/stock/adjustments${query ? `?${query}` : ""}`,
    );
  },

  /**
   * Lấy sổ kho (mọi biến động nhập, bán, trả, kiểm kho)
   * GET /api/v1/stock/movements
   */
  getMovements: async (params?: {
    branchId?: string;
    productId?: string;
    type?: StockMovementType | "";
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<ApiResponse<StockMovement[]> & { pagination?: Pagination }> => {
    const searchParams = new URLSearchParams();
    if (params?.branchId) searchParams.append("branchId", params.branchId);
    if (params?.productId) searchParams.append("productId", params.productId);
    if (params?.type) searchParams.append("type", params.type);
    if (params?.search) searchParams.append("search", params.search);
    if (params?.page) searchParams.append("page", params.page.toString());
    if (params?.limit) searchParams.append("limit", params.limit.toString());

    const query = searchParams.toString();
    return apiGet<StockMovement[]>(
      `/stock/movements${query ? `?${query}` : ""}`,
    );
  },

  /**
   * Lấy lịch sử thay đổi giá bán theo chi nhánh
   * GET /api/v1/stock/price-history
   */
  getPriceHistory: async (params?: {
    branchId?: string;
    productId?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<ApiResponse<PriceHistoryItem[]> & { pagination?: Pagination }> => {
    const searchParams = new URLSearchParams();
    if (params?.branchId) searchParams.append("branchId", params.branchId);
    if (params?.productId) searchParams.append("productId", params.productId);
    if (params?.search) searchParams.append("search", params.search);
    if (params?.page) searchParams.append("page", params.page.toString());
    if (params?.limit) searchParams.append("limit", params.limit.toString());

    const query = searchParams.toString();
    return apiGet<PriceHistoryItem[]>(
      `/stock/price-history${query ? `?${query}` : ""}`,
    );
  },

  /**
   * Lấy tồn kho theo chi nhánh với pagination và search
   * GET /api/v1/stock/branch/:branchId
   */
  getByBranch: async (
    branchId: string,
    params?: StockQueryParams,
  ): Promise<ApiResponse<BranchProduct[]> & { pagination?: Pagination }> => {
    const searchParams = new URLSearchParams();
    if (params?.search) searchParams.append("search", params.search);
    if (params?.page) searchParams.append("page", params.page.toString());
    if (params?.limit) searchParams.append("limit", params.limit.toString());
    if (params?.lowStockOnly) searchParams.append("lowStockOnly", "true");

    const query = searchParams.toString();
    return apiGet<BranchProduct[]>(
      `/stock/branch/${branchId}${query ? `?${query}` : ""}`,
    );
  },

  /**
   * Lấy tồn kho theo sản phẩm
   * GET /api/v1/stock/product/:productId
   */
  getByProduct: async (
    productId: string,
  ): Promise<ApiResponse<BranchProduct[]>> => {
    return apiGet<BranchProduct[]>(`/stock/product/${productId}`);
  },

  /**
   * Lấy tồn kho cụ thể
   * GET /api/v1/stock/branch/:branchId/product/:productId
   */
  getStock: async (
    branchId: string,
    productId: string,
  ): Promise<ApiResponse<BranchProduct>> => {
    return apiGet<BranchProduct>(
      `/stock/branch/${branchId}/product/${productId}`,
    );
  },

  /**
   * Lấy thông tin sản phẩm theo chi nhánh (stock, salePrice, minStock)
   * GET /api/v1/stock/branch/:branchId/product/:productId
   */
  getProductInfo: async (
    branchId: string,
    productId: string,
  ): Promise<
    ApiResponse<{
      branchId: string;
      productId: string;
      stock: number;
      salePrice: number;
      minStock: number;
    }>
  > => {
    return apiGet<{
      branchId: string;
      productId: string;
      stock: number;
      salePrice: number;
      minStock: number;
    }>(`/stock/branch/${branchId}/product/${productId}`);
  },

  /**
   * Lấy danh sách sản phẩm sắp hết hàng
   * GET /api/v1/stock/branch/:branchId/low-stock
   */
  getLowStock: async (
    branchId: string,
  ): Promise<ApiResponse<BranchProduct[]>> => {
    return apiGet<BranchProduct[]>(`/stock/branch/${branchId}/low-stock`);
  },

  /**
   * Tìm sản phẩm trong kho theo barcode
   * GET /api/v1/stock/branch/:branchId/barcode/:barcode
   */
  getByBarcode: async (
    branchId: string,
    barcode: string,
  ): Promise<ApiResponse<BranchProduct>> => {
    return apiGet<BranchProduct>(
      `/stock/branch/${branchId}/barcode/${barcode}`,
    );
  },

  /**
   * Kiểm tra tồn kho
   * GET /api/v1/stock/branch/:branchId/product/:productId/check
   */
  checkAvailability: async (
    branchId: string,
    productId: string,
    quantity: number,
  ): Promise<ApiResponse<StockAvailability>> => {
    return apiGet<StockAvailability>(
      `/stock/branch/${branchId}/product/${productId}/check?quantity=${quantity}`,
    );
  },

  /**
   * Cập nhật mức tồn kho tối thiểu
   * PATCH /api/v1/stock/branch/:branchId/product/:productId/min-stock
   */
  setMinStock: async (
    branchId: string,
    productId: string,
    minStock: number,
  ): Promise<ApiResponse<BranchProduct>> => {
    return apiPatch<BranchProduct>(
      `/stock/branch/${branchId}/product/${productId}/min-stock`,
      { minStock },
    );
  },

  /**
   * Cập nhật ghi chú cho sản phẩm trong kho
   * PATCH /api/v1/stock/:id/note
   */
  updateNote: async (
    id: string,
    note: string,
    branchId?: string,
  ): Promise<ApiResponse<BranchProduct>> => {
    return apiPatch<BranchProduct>(`/stock/${id}/note`, { note, branchId });
  },

  /**
   * Cập nhật giá bán cho sản phẩm theo chi nhánh
   * PATCH /api/v1/stock/:id/sale-price
   */
  updateSalePrice: async (
    id: string,
    salePrice: number,
    branchId?: string,
  ): Promise<ApiResponse<BranchProduct> & { warning?: string | null }> => {
    return apiPatch<BranchProduct>(`/stock/${id}/sale-price`, {
      salePrice,
      branchId,
    }) as Promise<ApiResponse<BranchProduct> & { warning?: string | null }>;
  },

  setProductSalePrice: (productId: string, salePrice: number) =>
    apiPatch<BranchProduct>(`/stock/product/${productId}/sale-price`, { salePrice }) as Promise<
      ApiResponse<BranchProduct> & { warning?: string | null }
    >,

  /**
   * Cập nhật định mức tối thiểu cho sản phẩm theo chi nhánh
   * PATCH /api/v1/stock/:id/min-stock
   */
  updateMinStock: async (
    id: string,
    minStock: number,
    branchId?: string,
  ): Promise<ApiResponse<BranchProduct>> => {
    return apiPatch<BranchProduct>(`/stock/${id}/min-stock`, {
      minStock,
      branchId,
    });
  },

  /**
   * Cập nhật trạng thái bán cho sản phẩm theo chi nhánh
   * PATCH /api/v1/stock/:id/status
   */
  updateStatus: async (
    id: string,
    status: "active" | "inactive",
    branchId?: string,
  ): Promise<ApiResponse<BranchProduct>> => {
    return apiPatch<BranchProduct>(`/stock/${id}/status`, {
      status,
      branchId,
    });
  },

  /**
   * Cập nhật thông tin sản phẩm trong kho (giá bán, định mức tối thiểu, ghi chú)
   * Gọi nhiều API để cập nhật
   */
  updateBranchProduct: async (
    id: string,
    data: { salePrice?: number; minStock?: number; note?: string },
    branchId?: string,
  ): Promise<ApiResponse<BranchProduct>> => {
    const promises: Promise<ApiResponse<BranchProduct>>[] = [];

    if (data.salePrice !== undefined) {
      promises.push(
        apiPatch<BranchProduct>(`/stock/${id}/sale-price`, {
          salePrice: data.salePrice,
          branchId,
        }),
      );
    }
    if (data.note !== undefined) {
      promises.push(
        apiPatch<BranchProduct>(`/stock/${id}/note`, {
          note: data.note,
          branchId,
        }),
      );
    }

    if (promises.length === 0) {
      return {
        success: true,
        message: "No changes",
      } as ApiResponse<BranchProduct>;
    }

    const results = await Promise.all(promises);
    return results[results.length - 1]; // Return last result
  },
};

export default stockService;
