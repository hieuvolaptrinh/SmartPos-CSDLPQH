import { apiGet, apiPost, apiPut, apiPatch, apiDelete } from "./api.service";
import { ApiResponse } from "./api.config";

export interface Category {
  _id: string;
  name: string;
  desc?: string;
  description?: string;
  status?: "active" | "hidden";
  isActive?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCategoryRequest {
  name: string;
  desc?: string;
  description?: string;
}

export interface CategoryStats {
  total: number;
}


export interface UpdateCategoryRequest {
  name?: string;
  desc?: string;
  description?: string;
  isActive?: boolean;
}

export interface SearchCategoryParams {
  keyword?: string;
  isActive?: boolean;
}


export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginationParams {
  page?: number;
  limit?: number;
  search?: string;
  branchId?: string;
}

const categoryService = {
  /**
   * Lấy tất cả loại sản phẩm (có phân trang)
   * GET /api/v1/category
   */
  getAll: async (params?: PaginationParams): Promise<ApiResponse<Category[]> & { pagination?: Pagination }> => {
    const queryParams = new URLSearchParams();
    if (params?.page) queryParams.append("page", String(params.page));
    if (params?.limit) queryParams.append("limit", String(params.limit));
    if (params?.search) queryParams.append("search", params.search);
    if (params?.branchId) queryParams.append("branchId", params.branchId);
    
    const query = queryParams.toString();
    return apiGet<Category[]>(`/category${query ? `?${query}` : ""}`);
  },

  /**
   * Lấy thống kê loại sản phẩm
   * GET /api/v1/category/stats
   */
  getStats: async (branchId?: string): Promise<ApiResponse<CategoryStats>> => {
    const query = branchId ? `?branchId=${branchId}` : "";
    return apiGet<CategoryStats>(`/category/stats${query}`);
  },

  /**
   * Tìm kiếm loại sản phẩm
   * GET /api/v1/category/search
   */
  search: async (
    params: SearchCategoryParams & PaginationParams
  ): Promise<ApiResponse<Category[]>> => {
    const queryParams = new URLSearchParams();
    if (params.keyword) queryParams.append("keyword", params.keyword);
    if (params.isActive !== undefined)
      queryParams.append("isActive", String(params.isActive));
    if (params.page) queryParams.append("page", String(params.page));
    if (params.limit) queryParams.append("limit", String(params.limit));

    return apiGet<Category[]>(`/category/search?${queryParams.toString()}`);
  },

  /**
   * Lấy chi tiết loại sản phẩm
   * GET /api/v1/category/:id
   */
  getById: async (id: string): Promise<ApiResponse<Category>> => {
    return apiGet<Category>(`/category/${id}`);
  },

  /**
   * Tạo loại sản phẩm mới
   * POST /api/v1/category
   */
  create: async (
    data: CreateCategoryRequest
  ): Promise<ApiResponse<Category>> => {
    return apiPost<Category>("/category", data);
  },

  /**
   * Cập nhật loại sản phẩm
   * PUT /api/v1/category/:id
   */
  update: async (
    id: string,
    data: UpdateCategoryRequest
  ): Promise<ApiResponse<Category>> => {
    return apiPut<Category>(`/category/${id}`, data);
  },

  /**
   * Ẩn / Hiện danh mục (Admin only)
   * PATCH /api/v1/category/:id/status
   */
  updateStatus: async (
    id: string,
    status: "active" | "hidden"
  ): Promise<ApiResponse<Category>> => {
    return apiPatch<Category>(`/category/${id}/status`, { status });
  },

  /**
   * Xóa loại sản phẩm
   * DELETE /api/v1/category/:id
   */
  remove: async (id: string): Promise<ApiResponse> => {
    return apiDelete(`/category/${id}`);
  },

  /**
   * Xóa nhiều loại sản phẩm
   * POST /api/v1/category/delete-many
   */
  deleteMany: async (ids: string[]): Promise<ApiResponse> => {
    return apiPost("/category/delete-many", { ids });
  },
};

export default categoryService;
