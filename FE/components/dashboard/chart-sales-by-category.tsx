"use client";

import * as React from "react";
import { Pie, PieChart, Cell, ResponsiveContainer, Tooltip } from "recharts";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CategorySales } from "@/service/dashboard.service";
import { Skeleton } from "@/components/ui/skeleton";

interface ChartSalesByCategoryProps {
  data: CategorySales[];
  loading?: boolean;
}

const COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

export function ChartSalesByCategory({ data, loading }: ChartSalesByCategoryProps) {
  const filteredData = data.filter((item) => item.totalRevenue > 0);

  const totalRevenue = React.useMemo(() => {
    return filteredData.reduce((acc, curr) => acc + curr.totalRevenue, 0);
  }, [filteredData]);

  const chartData = filteredData.map((item, index) => {
    const percentage = totalRevenue > 0 ? ((item.totalRevenue / totalRevenue) * 100).toFixed(1) : "0";
    return {
      name: item.categoryName,
      value: item.totalRevenue,
      quantity: item.totalQuantity,
      percentage: `${percentage}%`,
      fill: COLORS[index % COLORS.length],
    };
  });

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(value);
  };

  if (loading) {
    return (
      <Card className="flex flex-col h-full">
        <CardHeader className="items-center pb-0">
          <CardTitle className="text-primary">Phân bổ theo danh mục</CardTitle>
          <CardDescription>Đang tải...</CardDescription>
        </CardHeader>
        <CardContent className="flex-1 pb-0">
          <Skeleton className="mx-auto aspect-square max-h-[280px] w-full" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col h-full">
      <CardHeader className="items-start pb-2">
        <CardTitle className="text-primary">Doanh thu theo danh mục</CardTitle>
        <CardDescription>Cơ cấu ngành hàng đóng góp doanh thu</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 pb-4">
        {chartData.length === 0 ? (
          <div className="flex items-center justify-center h-[260px] text-muted-foreground">
            Chưa có số liệu danh mục
          </div>
        ) : (
          <div className="flex flex-col h-full justify-between">
            <div className="h-[200px] w-full relative">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Tooltip
                    formatter={(value: any, name: any, props: any) => [
                      `${new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(Number(value))} (${props.payload.percentage})`,
                      name,
                    ]}
                  />
                  <Pie
                    data={chartData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={75}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.fill} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-xs text-muted-foreground">Ngành hàng</span>
                <span className="text-sm font-bold">{chartData.length} nhóm</span>
              </div>
            </div>

            {/* Category legends */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1.5 mt-3 pt-2 border-t">
              {chartData.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2 text-xs">
                  <div
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.fill }}
                  />
                  <span className="truncate flex-1 font-medium">{item.name}</span>
                  <span className="text-muted-foreground font-mono text-[11px] shrink-0">{item.percentage}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
