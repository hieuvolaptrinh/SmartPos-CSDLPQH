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
import { TrendingUp } from "lucide-react";

interface ChartTopProductsProps {
  data: TopProduct[];
  loading?: boolean;
}

const chartConfig = {
  totalQuantity: {
    label: "Số lượng bán",
    color: "var(--primary)",
  },
} satisfies ChartConfig;

export function ChartTopProducts({ data, loading }: ChartTopProductsProps) {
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
            <TrendingUp className="h-5 w-5 text-primary" />
            Top 10 sản phẩm bán chạy nhất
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
          <TrendingUp className="h-5 w-5 text-primary" />
          Top 10 sản phẩm bán chạy nhất
        </CardTitle>
        <CardDescription>Xếp theo tổng số lượng sản phẩm bán ra</CardDescription>
      </CardHeader>
      <CardContent>
        {chartData.length === 0 ? (
          <div className="flex items-center justify-center h-[340px] text-muted-foreground">
            Chưa có sản phẩm nào bán ra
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
              <Bar dataKey="quantity" fill="var(--primary)" radius={6} maxBarSize={16} />
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}
