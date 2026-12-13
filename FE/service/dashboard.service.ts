import { apiGet } from "./api.service";
import { ApiResponse } from "./api.config";

export interface DashboardSummary {
  period: string;
  startDate: string;
  endDate: string;
  revenue: number;
  totalCostOfGoodsSold?: number;
  grossProfit?: number;
  profitMargin?: number;
  costedOrders?: number;
  uncostedOrders?: number;
  totalImportCost: number;
  totalOrders: number;
  totalImportReceipts: number;
  totalProducts: number;
}

export interface DailyStats {
  _id: string; // date string YYYY-MM-DD
  revenue: number;
  costOfGoodsSold?: number;
  grossProfit?: number;
  orders: number;
}

export interface TopProduct {
  _id: string;
  productName: string;
  totalQuantity: number;
  totalRevenue: number;
}

export interface PaymentMethodStats {
  _id: "cash" | "card" | "transfer";
  totalAmount: number;
  count: number;
}

export interface LowStockProduct {
  _id?: string;
  branchId?: string;
  branchName?: string;
  productId: string;
  barcode?: string;
  productCode?: string;
  productName: string;
  stock: number;
  minStock: number;
  unit?: string;
}

export interface BranchRevenue {
  _id: string;
  branchName: string;
  totalRevenue: number;
  totalOrders: number;
}

export interface CategorySales {
  _id: string;
  categoryName: string;
  totalQuantity: number;
  totalRevenue: number;
}

export interface FullDashboard {
  summary: DashboardSummary;
  dailyStats: DailyStats[];
  topProducts: TopProduct[];
  leastSellingProducts: TopProduct[];
  paymentStats: PaymentMethodStats[];
  revenueByBranch: BranchRevenue[];
  salesByCategory: CategorySales[];
  lowStockAlert: LowStockProduct[];
}

export interface DashboardParams {
  period?: "today" | "yesterday" | "week" | "month" | "last_month" | "3month" | "6month" | "year";
  branchId?: string;
  startDate?: string;
  endDate?: string;
}

export const dashboardService = {
  /**
   * Lấy toàn bộ dashboard
   * GET /v1/dashboard/full
   */
  getFullDashboard: async (
    params?: DashboardParams
  ): Promise<ApiResponse<FullDashboard>> => {
    const queryParams = new URLSearchParams();
    if (params?.period) queryParams.append("period", params.period);
    if (params?.branchId) queryParams.append("branchId", params.branchId);
    if (params?.startDate) queryParams.append("startDate", params.startDate);
    if (params?.endDate) queryParams.append("endDate", params.endDate);

    const query = queryParams.toString();
    return apiGet<FullDashboard>(`/dashboard/full${query ? `?${query}` : ""}`);
  },

  /**
   * Lấy tổng quan (KPI cards)
   * GET /v1/dashboard/summary
   */
  getSummary: async (
    params?: DashboardParams
  ): Promise<ApiResponse<DashboardSummary>> => {
    const queryParams = new URLSearchParams();
    if (params?.period) queryParams.append("period", params.period);
    if (params?.branchId) queryParams.append("branchId", params.branchId);
    if (params?.startDate) queryParams.append("startDate", params.startDate);
    if (params?.endDate) queryParams.append("endDate", params.endDate);

    const query = queryParams.toString();
    return apiGet<DashboardSummary>(
      `/dashboard/summary${query ? `?${query}` : ""}`
    );
  },

  /**
   * Lấy thống kê doanh thu theo ngày
   * GET /v1/dashboard/daily-stats
   */
  getDailyStats: async (
    params?: DashboardParams
  ): Promise<ApiResponse<DailyStats[]>> => {
    const queryParams = new URLSearchParams();
    if (params?.period) queryParams.append("period", params.period);
    if (params?.branchId) queryParams.append("branchId", params.branchId);
    if (params?.startDate) queryParams.append("startDate", params.startDate);
    if (params?.endDate) queryParams.append("endDate", params.endDate);

    const query = queryParams.toString();
    return apiGet<DailyStats[]>(
      `/dashboard/daily-stats${query ? `?${query}` : ""}`
    );
  },

  /**
   * Lấy sản phẩm bán chạy nhất
   * GET /v1/dashboard/top-products
   */
  getTopProducts: async (
    params?: DashboardParams & { limit?: number }
  ): Promise<ApiResponse<TopProduct[]>> => {
    const queryParams = new URLSearchParams();
    if (params?.period) queryParams.append("period", params.period);
    if (params?.branchId) queryParams.append("branchId", params.branchId);
    if (params?.limit) queryParams.append("limit", String(params.limit));
    if (params?.startDate) queryParams.append("startDate", params.startDate);
    if (params?.endDate) queryParams.append("endDate", params.endDate);

    const query = queryParams.toString();
    return apiGet<TopProduct[]>(
      `/dashboard/top-products${query ? `?${query}` : ""}`
    );
  },

  /**
   * Lấy sản phẩm bán chậm nhất (leastSelling)
   * GET /v1/dashboard/least-selling-products
   */
  getLeastSellingProducts: async (
    params?: DashboardParams & { limit?: number }
  ): Promise<ApiResponse<TopProduct[]>> => {
    const queryParams = new URLSearchParams();
    if (params?.period) queryParams.append("period", params.period);
    if (params?.branchId) queryParams.append("branchId", params.branchId);
    if (params?.limit) queryParams.append("limit", String(params.limit));
    if (params?.startDate) queryParams.append("startDate", params.startDate);
    if (params?.endDate) queryParams.append("endDate", params.endDate);

    const query = queryParams.toString();
    return apiGet<TopProduct[]>(
      `/dashboard/least-selling-products${query ? `?${query}` : ""}`
    );
  },

  /**
   * Lấy doanh thu theo chi nhánh (Chỉ Admin)
   * GET /v1/dashboard/revenue-by-branch
   */
  getRevenueByBranch: async (
    params?: DashboardParams
  ): Promise<ApiResponse<BranchRevenue[]>> => {
    const queryParams = new URLSearchParams();
    if (params?.period) queryParams.append("period", params.period);
    if (params?.startDate) queryParams.append("startDate", params.startDate);
    if (params?.endDate) queryParams.append("endDate", params.endDate);

    const query = queryParams.toString();
    return apiGet<BranchRevenue[]>(
      `/dashboard/revenue-by-branch${query ? `?${query}` : ""}`
    );
  },

  /**
   * Lấy doanh số phân bổ theo danh mục sản phẩm
   * GET /v1/dashboard/sales-by-category
   */
  getSalesByCategory: async (
    params?: DashboardParams
  ): Promise<ApiResponse<CategorySales[]>> => {
    const queryParams = new URLSearchParams();
    if (params?.period) queryParams.append("period", params.period);
    if (params?.branchId) queryParams.append("branchId", params.branchId);
    if (params?.startDate) queryParams.append("startDate", params.startDate);
    if (params?.endDate) queryParams.append("endDate", params.endDate);

    const query = queryParams.toString();
    return apiGet<CategorySales[]>(
      `/dashboard/sales-by-category${query ? `?${query}` : ""}`
    );
  },

  /**
   * Lấy thống kê theo phương thức thanh toán
   * GET /v1/dashboard/payment-stats
   */
  getPaymentStats: async (
    params?: DashboardParams
  ): Promise<ApiResponse<PaymentMethodStats[]>> => {
    const queryParams = new URLSearchParams();
    if (params?.period) queryParams.append("period", params.period);
    if (params?.branchId) queryParams.append("branchId", params.branchId);
    if (params?.startDate) queryParams.append("startDate", params.startDate);
    if (params?.endDate) queryParams.append("endDate", params.endDate);

    const query = queryParams.toString();
    return apiGet<PaymentMethodStats[]>(
      `/dashboard/payment-stats${query ? `?${query}` : ""}`
    );
  },

  /**
   * Lấy cảnh báo sắp hết hàng
   * GET /v1/dashboard/low-stock hoặc /v1/dashboard/low-stock/:branchId
   */
  getLowStockAlert: async (
    branchId?: string
  ): Promise<ApiResponse<LowStockProduct[]>> => {
    return apiGet<LowStockProduct[]>(
      branchId ? `/dashboard/low-stock/${branchId}` : `/dashboard/low-stock`
    );
  },
};

export default dashboardService;
