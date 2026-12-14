"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import {
  SectionCards,
  ChartDailyRevenue,
  ChartPaymentMethods,
  ChartRevenueByBranch,
  ChartSalesByCategory,
  TableTopProducts,
} from "@/components/dashboard";
import { TableLowStockAlert } from "@/components/dashboard/table-low-stock-alert";
import dashboardService, {
  DashboardSummary,
  DailyStats,
  TopProduct,
  BranchRevenue,
  CategorySales,
  PaymentMethodStats,
  LowStockProduct,
} from "@/service/dashboard.service";
import branchService, { Branch } from "@/service/branch.service";
import { eventBus, Events } from "@/lib/data-events";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Loader2,
  RefreshCw,
  LayoutDashboard,
  TrendingUp,
  Package,
  Building2,
} from "lucide-react";
import { Button } from "@/components/ui/button";

type PeriodType =
  | "today"
  | "yesterday"
  | "week"
  | "month"
  | "last_month"
  | "3month"
  | "6month"
  | "year";

const periodLabels: Record<string, string> = {
  today: "Hôm nay",
  yesterday: "Hôm qua",
  week: "Tuần này",
  month: "Tháng này",
  last_month: "Tháng trước",
  "3month": "3 tháng qua",
  "6month": "6 tháng qua",
  year: "Năm nay",
};

export default function DashboardPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const isAdmin = user?.role === "admin";
  const isStaff = user?.role === "staff";
  const userRole = user?.role || "staff";

  // Staff không có quyền xem báo cáo Dashboard -> chuyển thẳng tới màn hình bán hàng POS
  React.useEffect(() => {
    if (!authLoading && isStaff) {
      router.replace("/trang-quan-ly/hoa-don/tao-moi");
    }
  }, [authLoading, isStaff, router]);

  // Branch filter state (admin only)
  const [branches, setBranches] = React.useState<Branch[]>([]);
  const [filterBranchId, setFilterBranchId] = React.useState<string>("all");

  // Single global period for all dashboard data
  const [period, setPeriod] = React.useState<PeriodType>("month");

  // Effective branchId for API calls
  const effectiveBranchId = React.useMemo(() => {
    if (isAdmin) {
      return filterBranchId !== "all" ? filterBranchId : undefined;
    }
    // Staff/Manager always uses their own branch
    return user?.branchId;
  }, [isAdmin, filterBranchId, user?.branchId]);

  // States
  const [loading, setLoading] = React.useState(true);
  const [summary, setSummary] = React.useState<DashboardSummary | undefined>();
  const [dailyStats, setDailyStats] = React.useState<DailyStats[]>([]);
  const [topProducts, setTopProducts] = React.useState<TopProduct[]>([]);
  const [revenueByBranch, setRevenueByBranch] = React.useState<BranchRevenue[]>([]);
  const [salesByCategory, setSalesByCategory] = React.useState<CategorySales[]>([]);
  const [paymentStats, setPaymentStats] = React.useState<PaymentMethodStats[]>([]);
  const [lowStockItems, setLowStockItems] = React.useState<LowStockProduct[]>([]);
  const [userBranch, setUserBranch] = React.useState<Branch | null>(null);

  // Fetch branches (admin gets all branches, staff/manager gets their branch info)
  React.useEffect(() => {
    if (isAdmin) {
      const fetchBranches = async () => {
        try {
          const res = await branchService.getAll();
          if (res.data) setBranches(res.data);
        } catch (error) {
          console.error("Failed to fetch branches:", error);
        }
      };

      fetchBranches();
    } else if (user?.branchId) {
      const fetchUserBranch = async () => {
        try {
          const res = await branchService.getById(user.branchId!);
          if (res.data) setUserBranch(res.data);
        } catch (error) {
          console.error("Failed to fetch user branch:", error);
        }
      };

      fetchUserBranch();
    }
  }, [isAdmin, user?.branchId]);

  // Main fetch function for all dashboard data
  const fetchDashboardData = React.useCallback(async () => {
    if (!user || isStaff) return;

    setLoading(true);

    try {
      // Fetch all data in parallel
      const results = await Promise.allSettled([
        dashboardService.getSummary({ period, branchId: effectiveBranchId }),
        dashboardService.getDailyStats({ period, branchId: effectiveBranchId }),
        dashboardService.getTopProducts({ period, limit: 10, branchId: effectiveBranchId }),
        isAdmin ? dashboardService.getRevenueByBranch({ period }) : Promise.resolve(null),
        dashboardService.getSalesByCategory({ period, branchId: effectiveBranchId }),
        dashboardService.getPaymentStats({ period, branchId: effectiveBranchId }),
        dashboardService.getLowStockAlert(effectiveBranchId),
      ]);

      // Process results
      if (results[0].status === "fulfilled" && results[0].value?.data) {
        setSummary(results[0].value.data);
      }
      if (results[1].status === "fulfilled" && results[1].value?.data) {
        setDailyStats(results[1].value.data);
      }
      if (results[2].status === "fulfilled" && results[2].value?.data) {
        setTopProducts(results[2].value.data);
      }
      if (results[3].status === "fulfilled" && results[3].value && (results[3].value as any)?.data) {
        setRevenueByBranch((results[3].value as any).data);
      }
      if (results[4].status === "fulfilled" && results[4].value?.data) {
        setSalesByCategory(results[4].value.data);
      }
      if (results[5].status === "fulfilled" && results[5].value?.data) {
        setPaymentStats(results[5].value.data);
      }
      if (results[6].status === "fulfilled" && results[6].value?.data) {
        setLowStockItems(results[6].value.data);
      }
    } catch (error) {
      console.error("Error fetching dashboard data:", error);
    } finally {
      setLoading(false);
    }
  }, [user, period, effectiveBranchId, isAdmin, isStaff]);

  // Fetch data when dependencies change
  React.useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // Subscribe to real-time data change events
  React.useEffect(() => {
    const unsubscribe = eventBus.on(Events.DATA_CHANGED, () => {
      console.log("Data changed event received, refreshing dashboard...");
      fetchDashboardData();
    });
    return () => unsubscribe();
  }, [fetchDashboardData]);

  if (authLoading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="flex flex-col items-center gap-2">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Đang tải dữ liệu người dùng...</p>
        </div>
      </div>
    );
  }

  // Get current branch name for display
  const currentBranchName = () => {
    if (isAdmin) {
      if (filterBranchId !== "all") {
        return branches.find((b) => b._id === filterBranchId)?.branchName || "Chi nhánh đã chọn";
      }
      return "Toàn hệ thống";
    }
    return userBranch?.branchName || "Chi nhánh của bạn";
  };

  return (
    <div className="flex flex-1 flex-col gap-6 py-4">
      {/* Top Header & Filters Bar */}
      <div className="px-4 lg:px-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-primary">
              Báo cáo & Phân tích
            </h1>
            <Badge variant="outline" className="uppercase font-semibold text-xs text-primary border-primary">
              {userRole}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Xin chào <span className="font-semibold text-foreground">{user?.name || user?.userName}</span> | Phạm vi dữ liệu:{" "}
            <span className="font-medium text-foreground">{currentBranchName()}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Branch Filter for Admin */}
          {isAdmin && (
            <Select value={filterBranchId} onValueChange={setFilterBranchId}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Tất cả chi nhánh" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toàn bộ chi nhánh</SelectItem>
                {branches.map((branch) => (
                  <SelectItem key={branch._id} value={branch._id}>
                    {branch.branchName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {/* Period Selector */}
          <Select value={period} onValueChange={(p) => setPeriod(p as PeriodType)}>
            <SelectTrigger className="w-[140px]">
              <SelectValue placeholder="Chọn kỳ" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="today">Hôm nay</SelectItem>
              <SelectItem value="yesterday">Hôm qua</SelectItem>
              <SelectItem value="week">Tuần này</SelectItem>
              <SelectItem value="month">Tháng này</SelectItem>
              <SelectItem value="last_month">Tháng trước</SelectItem>
              <SelectItem value="3month">3 tháng qua</SelectItem>
              <SelectItem value="6month">6 tháng qua</SelectItem>
              <SelectItem value="year">Năm nay</SelectItem>
            </SelectContent>
          </Select>

          {/* Refresh Button */}
          <Button
            variant="outline"
            size="icon"
            onClick={() => fetchDashboardData()}
            disabled={loading}
            title="Làm mới dữ liệu"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {/* 1. KPI Summary Cards */}
      <SectionCards
        stats={summary}
        loading={loading}
        period={period}
      />

      {/* 2. Structured Layout with Navigation Tabs */}
      <div className="px-4 lg:px-6">
        <Tabs defaultValue="overview" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <TabsList className="h-10 bg-muted/70 p-1">
              <TabsTrigger value="overview" className="gap-1.5 text-xs sm:text-sm">
                <LayoutDashboard className="h-4 w-4" />
                Tổng quan
              </TabsTrigger>
              <TabsTrigger value="revenue" className="gap-1.5 text-xs sm:text-sm">
                <TrendingUp className="h-4 w-4" />
                Doanh thu & Thu chi
              </TabsTrigger>
              <TabsTrigger value="products" className="gap-1.5 text-xs sm:text-sm">
                <Package className="h-4 w-4" />
                Sản phẩm
              </TabsTrigger>
              {isAdmin && (
                <TabsTrigger value="branches" className="gap-1.5 text-xs sm:text-sm">
                  <Building2 className="h-4 w-4" />
                  Chi nhánh
                </TabsTrigger>
              )}
            </TabsList>
            <span className="text-xs text-muted-foreground hidden md:inline-block">
              Số liệu thống kê: <strong className="text-foreground">{periodLabels[period] || period}</strong>
            </span>
          </div>

          {/* TAB 1: TỔNG QUAN (Bố cục Bento Grid đa cột khoa học) */}
          <TabsContent value="overview" className="space-y-6 focus-visible:outline-none">
            {/* Hàng 1: Doanh thu theo ngày (8 cột) + Phân bổ danh mục (4 cột) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-8">
                <ChartDailyRevenue data={dailyStats} loading={loading} period={period} />
              </div>
              <div className="lg:col-span-4">
                <ChartSalesByCategory data={salesByCategory} loading={loading} />
              </div>
            </div>

            {/* Hàng 2: Phương thức thanh toán (Full width - không gian rộng rãi, không bị dồn chữ) */}
            <div>
              <ChartPaymentMethods data={paymentStats} loading={loading} />
            </div>

            {/* Hàng 3: So sánh doanh thu chi nhánh (Toàn màn hình nếu là admin) */}
            {isAdmin && (
              <div>
                <ChartRevenueByBranch data={revenueByBranch} loading={loading} />
              </div>
            )}

            {/* Hàng 4: Cảnh báo hàng sắp hết */}
            <div>
              <TableLowStockAlert
                data={lowStockItems}
                loading={loading}
                showBranch={isAdmin && !effectiveBranchId}
              />
            </div>

            {/* Hàng 5: Bảng xếp hạng sản phẩm bán chạy Full Width */}
            <div>
              <TableTopProducts data={topProducts} loading={loading} period={period} />
            </div>
          </TabsContent>

          {/* TAB 2: DOANH THU & DÒNG TIỀN */}
          <TabsContent value="revenue" className="space-y-6 focus-visible:outline-none">
            <div>
              <ChartDailyRevenue data={dailyStats} loading={loading} period={period} />
            </div>
            <div>
              <ChartPaymentMethods data={paymentStats} loading={loading} />
            </div>
            <div>
              <ChartSalesByCategory data={salesByCategory} loading={loading} />
            </div>
          </TabsContent>

          {/* TAB 3: HIỆU QUẢ SẢN PHẨM */}
          <TabsContent value="products" className="space-y-6 focus-visible:outline-none">
            <div>
              <TableLowStockAlert
                data={lowStockItems}
                loading={loading}
                showBranch={isAdmin && !effectiveBranchId}
              />
            </div>
            <div>
              <TableTopProducts data={topProducts} loading={loading} period={period} />
            </div>
          </TabsContent>

          {/* TAB 4: HIỆU QUẢ CHI NHÁNH (ADMIN ONLY) */}
          {isAdmin && (
            <TabsContent value="branches" className="space-y-6 focus-visible:outline-none">
              <div>
                <ChartRevenueByBranch data={revenueByBranch} loading={loading} />
              </div>
            </TabsContent>
          )}
        </Tabs>
      </div>
    </div>
  );
}
