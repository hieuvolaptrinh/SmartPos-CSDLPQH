"use client";

import * as React from "react";
import { useAuth } from "@/hooks/useAuth";
import {
  SectionCards,
  ChartDailyRevenue,
  ChartPaymentMethods,
  ChartRevenueByBranch,
  ChartSalesByCategory,
  ChartTopProducts,
  ChartLeastSellingProducts,
  TableTopProducts,
} from "@/components/dashboard";
import dashboardService, {
  DashboardSummary,
  DailyStats,
  TopProduct,
  BranchRevenue,
  CategorySales,
  PaymentMethodStats,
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
import { Loader2, RefreshCw } from "lucide-react";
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

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const isAdmin = user?.role === "admin";
  const userRole = user?.role || "staff";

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
  const [leastSellingProducts, setLeastSellingProducts] = React.useState<TopProduct[]>([]);
  const [revenueByBranch, setRevenueByBranch] = React.useState<BranchRevenue[]>([]);
  const [salesByCategory, setSalesByCategory] = React.useState<CategorySales[]>([]);
  const [paymentStats, setPaymentStats] = React.useState<PaymentMethodStats[]>([]);

  // Fetch branches (admin only)
  React.useEffect(() => {
    if (!isAdmin) return;

    const fetchBranches = async () => {
      try {
        const res = await branchService.getAll();
        if (res.data) setBranches(res.data);
      } catch (error) {
        console.error("Failed to fetch branches:", error);
      }
    };

    fetchBranches();
  }, [isAdmin]);

  // Main fetch function for all dashboard data
  const fetchDashboardData = React.useCallback(async () => {
    if (!user) return;

    setLoading(true);

    try {
      // Fetch all data in parallel
      const results = await Promise.allSettled([
        dashboardService.getSummary({ period, branchId: effectiveBranchId }),
        dashboardService.getDailyStats({ period, branchId: effectiveBranchId }),
        dashboardService.getTopProducts({ period, limit: 10, branchId: effectiveBranchId }),
        dashboardService.getLeastSellingProducts({ period, limit: 10, branchId: effectiveBranchId }),
        isAdmin ? dashboardService.getRevenueByBranch({ period }) : Promise.resolve(null),
        dashboardService.getSalesByCategory({ period, branchId: effectiveBranchId }),
        dashboardService.getPaymentStats({ period, branchId: effectiveBranchId }),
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
      if (results[3].status === "fulfilled" && results[3].value?.data) {
        setLeastSellingProducts(results[3].value.data);
      }
      if (results[4].status === "fulfilled" && results[4].value && (results[4].value as any)?.data) {
        setRevenueByBranch((results[4].value as any).data);
      }
      if (results[5].status === "fulfilled" && results[5].value?.data) {
        setSalesByCategory(results[5].value.data);
      }
      if (results[6].status === "fulfilled" && results[6].value?.data) {
        setPaymentStats(results[6].value.data);
      }
    } catch (error) {
      console.error("Error fetching dashboard data:", error);
    } finally {
      setLoading(false);
    }
  }, [user, period, effectiveBranchId, isAdmin]);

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
    return "Chi nhánh của bạn";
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

      {/* 2. Payment Method Stats (Recharts Donut/Pie + Cards) */}
      <div className="px-4 lg:px-6">
        <ChartPaymentMethods data={paymentStats} loading={loading} />
      </div>

      {/* 3. Daily Revenue Recharts Area Chart */}
      <div className="px-4 lg:px-6">
        <ChartDailyRevenue data={dailyStats} loading={loading} period={period} />
      </div>

      {/* 4. Top Selling & Least Selling Products */}
      <div className="px-4 lg:px-6 grid gap-6 lg:grid-cols-2">
        <ChartTopProducts data={topProducts} loading={loading} />
        <ChartLeastSellingProducts data={leastSellingProducts} loading={loading} />
      </div>

      {/* 5. Revenue by Branch (Admin) & Sales by Category */}
      <div className={`px-4 lg:px-6 grid gap-6 ${isAdmin ? "lg:grid-cols-3" : "lg:grid-cols-1"}`}>
        {isAdmin && (
          <div className="lg:col-span-2">
            <ChartRevenueByBranch data={revenueByBranch} loading={loading} />
          </div>
        )}
        <div className={isAdmin ? "lg:col-span-1" : "w-full"}>
          <ChartSalesByCategory data={salesByCategory} loading={loading} />
        </div>
      </div>

      {/* 6. Top Products Ranking Table */}
      <div className="px-4 lg:px-6">
        <TableTopProducts data={topProducts} loading={loading} period={period} />
      </div>
    </div>
  );
}
