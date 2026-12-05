/**
 * Application route paths
 */
export const ROUTES = {
  HOME: "/",

  // Auth routes
  AUTH: {
    LOGIN: "/dang-nhap",
  },

  // Dashboard/Management routes
  DASHBOARD: {
    HOME: "/trang-quan-ly",
    PRODUCTS: "/trang-quan-ly/san-pham",
    PRODUCT_TYPES: "/trang-quan-ly/loai-san-pham",
    IMPORTS: "/trang-quan-ly/nhap-hang",
    INVOICES: "/trang-quan-ly/hoa-don",
    USERS: "/trang-quan-ly/nguoi-dung",
    BRANCHES: "/trang-quan-ly/chi-nhanh",
  },
} as const;

/**
 * API route paths
 */
export const API_ROUTES = {
  AUTH: {
    LOGIN: "/auth/login",
    LOGOUT: "/auth/logout",
    REFRESH: "/auth/refresh_token",
    ME: "/auth/me",
    CHANGE_PASSWORD: "/auth/change-password",
  },

  USERS: {
    LIST: "/user",
    DETAIL: (id: string) => `/user/${id}`,
    CREATE: "/user",
    UPDATE: (id: string) => `/user/${id}`,
    DELETE: (id: string) => `/user/${id}`,
  },

  BRANCHES: {
    LIST: "/branch",
    DETAIL: (id: string) => `/branch/${id}`,
    CREATE: "/branch",
    UPDATE: (id: string) => `/branch/${id}`,
    DELETE: (id: string) => `/branch/${id}`,
  },

  CATEGORIES: {
    LIST: "/category",
    DETAIL: (id: string) => `/category/${id}`,
    CREATE: "/category",
    UPDATE: (id: string) => `/category/${id}`,
    DELETE: (id: string) => `/category/${id}`,
  },

  PRODUCTS: {
    LIST: "/product",
    DETAIL: (id: string) => `/product/${id}`,
    CREATE: "/product",
    UPDATE: (id: string) => `/product/${id}`,
    DELETE: (id: string) => `/product/${id}`,
  },

  RECEIPTS: {
    LIST: "/receipt",
    DETAIL: (id: string) => `/receipt/${id}`,
    CREATE: "/receipt",
  },

  IMPORT_RECEIPTS: {
    LIST: "/import-receipt",
    DETAIL: (id: string) => `/import-receipt/${id}`,
    CREATE: "/import-receipt",
  },

  STOCK: {
    LIST: "/stock",
    BY_BRANCH: (branchId: string) => `/stock/branch/${branchId}`,
  },

  DASHBOARD: {
    SUMMARY: "/dashboard/summary",
    STATS: "/dashboard/stats",
  },

  UPLOAD: {
    SINGLE: "/upload",
    MULTIPLE: "/upload/multiple",
  },
} as const;
