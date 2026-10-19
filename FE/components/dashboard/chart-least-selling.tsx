"use client";

import * as React from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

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
import { TopProduct } from "@/service/dashboard.service";
import { Skeleton } from "@/components/ui/skeleton";
import { TrendingDown } from "lucide-react";

interface ChartLeastSellingProductsProps {
  data: TopProduct[];
  loading?: boolean;
}

const chartConfig = {
  totalQuantity: {
    label: "Số lượng bán",
    color: "var(--warning)",
  },
} satisfies ChartConfig;

export function ChartLeastSellingProducts({
  data,
  loading,
}: ChartLeastSellingProductsProps) {
  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
      notation: "compact",
    }).format(value);
  };

  const chartData = data.slice(0, 10).map((item) => ({
    name:
      item.productName.length > 22
        ? item.productName.substring(0, 22) + "..."
        : item.productName,
    fullName: item.productName,
    quantity: item.totalQuantity,
    revenue: item.totalRevenue,
  }));

  if (loading) {
    return (
      <Card className="flex flex-col h-full">
        <CardHeader>
          <CardTitle className="text-primary flex items-center gap-2">
            <TrendingDown className="h-5 w-5 text-warning" />
            Top sản phẩm bán chậm nhất
          </CardTitle>
          <CardDescription>Đang tải...</CardDescription>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-[340px] w-full" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col h-full">
      <CardHeader>
        <CardTitle className="text-primary flex items-center gap-2">
          <TrendingDown className="h-5 w-5 text-warning" />
          Top sản phẩm bán chậm nhất
        </CardTitle>
        <CardDescription>Các sản phẩm có lượng tiêu thụ ít nhất</CardDescription>
      </CardHeader>
      <CardContent>
        {chartData.length === 0 ? (
          <div className="flex items-center justify-center h-[340px] text-muted-foreground">
            Chưa có dữ liệu sản phẩm
          </div>
        ) : (
          <ChartContainer config={chartConfig} className="aspect-auto h-[340px] w-full">
            <BarChart
              accessibilityLayer
              data={chartData}
              layout="vertical"
              margin={{ left: 10, right: 25 }}
            >
              <CartesianGrid horizontal={false} strokeDasharray="3 3" />
              <YAxis
                dataKey="name"
                type="category"
                tickLine={false}
                tickMargin={6}
                axisLine={false}
                width={140}
                className="text-xs"
              />
              <XAxis dataKey="quantity" type="number" hide />
              <ChartTooltip
                cursor={false}
                content={
                  <ChartTooltipContent
                    formatter={(value, name, item) => (
                      <div className="flex flex-col gap-1">
                        <span className="font-semibold text-foreground">{item.payload.fullName}</span>
                        <span>Đã bán: {item.payload.quantity.toLocaleString("vi-VN")} cái</span>
                        <span>Doanh thu: {formatCurrency(item.payload.revenue)}</span>
                      </div>
                    )}
                    indicator="dot"
                  />
                }
              />
              <Bar dataKey="quantity" fill="var(--warning)" radius={6} maxBarSize={16} />
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}
