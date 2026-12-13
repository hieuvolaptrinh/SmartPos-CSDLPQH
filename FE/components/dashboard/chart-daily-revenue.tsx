"use client";

import * as React from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { DailyStats } from "@/service/dashboard.service";
import { Skeleton } from "@/components/ui/skeleton";

interface ChartDailyRevenueProps {
  data: DailyStats[];
  loading?: boolean;
  period: string;
}

const chartConfig = {
  revenue: {
    label: "Doanh thu",
    color: "var(--primary)",
  },
  grossProfit: {
    label: "Lợi nhuận gộp",
    color: "#10b981",
  },
  orders: {
    label: "Số đơn",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig;

export function ChartDailyRevenue({ data, loading, period }: ChartDailyRevenueProps) {
  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
    }).format(value);
  };

  const formatYAxis = (value: number) => {
    if (value >= 1_000_000_000) {
      return `${(value / 1_000_000_000).toFixed(1)}B`;
    }
    if (value >= 1_000_000) {
      return `${(value / 1_000_000).toFixed(1)}M`;
    }
    if (value >= 1_000) {
      return `${(value / 1_000).toFixed(0)}K`;
    }
    return value.toString();
  };

  const chartData = data.map((item) => ({
    date: item._id,
    revenue: item.revenue,
    grossProfit: item.grossProfit ?? 0,
    orders: item.orders,
  }));

  const getPeriodLabel = () => {
    switch (period) {
      case "today":
        return "hôm nay";
      case "yesterday":
        return "hôm qua";
      case "week":
        return "tuần này";
      case "month":
        return "tháng này";
      case "last_month":
        return "tháng trước";
      case "3month":
        return "3 tháng qua";
      case "6month":
        return "6 tháng qua";
      case "year":
        return "năm nay";
      default:
        return "tháng này";
    }
  };

  if (loading) {
    return (
      <Card className="@container/card">
        <CardHeader>
          <CardTitle className="text-primary">Doanh thu theo thời gian</CardTitle>
          <CardDescription>Đang tải...</CardDescription>
        </CardHeader>
        <CardContent className="px-2 pt-4 sm:px-6 sm:pt-6">
          <Skeleton className="h-[260px] w-full" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="@container/card">
      <CardHeader>
        <CardTitle className="text-primary">Doanh thu &amp; Lợi nhuận theo thời gian</CardTitle>
        <CardDescription>
          Biểu đồ biến động doanh thu và lợi nhuận gộp {getPeriodLabel()}
        </CardDescription>
      </CardHeader>
      <CardContent className="px-2 pt-4 sm:px-6 sm:pt-6">
        {chartData.length === 0 ? (
          <div className="flex items-center justify-center h-[260px] text-muted-foreground">
            Chưa có dữ liệu giao dịch trong khoảng thời gian này
          </div>
        ) : (
          <ChartContainer
            config={chartConfig}
            className="aspect-auto h-[260px] w-full"
          >
            <AreaChart data={chartData}>
              <defs>
                <linearGradient id="fillRevenue" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="5%"
                    stopColor="var(--primary)"
                    stopOpacity={0.45}
                  />
                  <stop
                    offset="95%"
                    stopColor="var(--primary)"
                    stopOpacity={0.02}
                  />
                </linearGradient>
                <linearGradient id="fillGrossProfit" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="5%"
                    stopColor="#10b981"
                    stopOpacity={0.35}
                  />
                  <stop
                    offset="95%"
                    stopColor="#10b981"
                    stopOpacity={0.02}
                  />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.3} />
              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                minTickGap={32}
                tickFormatter={(value) => {
                  const date = new Date(value);
                  return date.toLocaleDateString("vi-VN", {
                    month: "short",
                    day: "numeric",
                  });
                }}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                tickFormatter={formatYAxis}
                width={65}
              />
              <ChartTooltip
                cursor={false}
                content={
                  <ChartTooltipContent
                    labelFormatter={(value) => {
                      return new Date(value).toLocaleDateString("vi-VN", {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      });
                    }}
                    formatter={(value, name) => {
                      if (name === "revenue") {
                        return <span>Doanh thu: {formatCurrency(value as number)}</span>;
                      }
                      if (name === "grossProfit") {
                        return <span>Lợi nhuận gộp: {formatCurrency(value as number)}</span>;
                      }
                      return <span>Số đơn: {(value as number).toLocaleString("vi-VN")}</span>;
                    }}
                    indicator="dot"
                  />
                }
              />
              <Area
                dataKey="revenue"
                type="natural"
                fill="url(#fillRevenue)"
                stroke="var(--primary)"
                strokeWidth={2.5}
              />
              <Area
                dataKey="grossProfit"
                type="natural"
                fill="url(#fillGrossProfit)"
                stroke="#10b981"
                strokeWidth={2}
              />
            </AreaChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}
