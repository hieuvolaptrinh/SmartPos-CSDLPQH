"use client";

import * as React from "react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Banknote, CreditCard, Smartphone } from "lucide-react";
import { PaymentMethodStats } from "@/service/dashboard.service";

interface ChartPaymentMethodsProps {
  data: PaymentMethodStats[];
  loading?: boolean;
}

const METHOD_CONFIG: Record<
  string,
  { label: string; color: string; icon: any; bgColor: string; borderColor: string }
> = {
  cash: {
    label: "Tiền mặt",
    color: "var(--payment-cash)",
    icon: Banknote,
    bgColor: "bg-payment-cash/10",
    borderColor: "border-payment-cash/20",
  },
  transfer: {
    label: "Chuyển khoản",
    color: "var(--payment-transfer)",
    icon: Smartphone,
    bgColor: "bg-payment-transfer/10",
    borderColor: "border-payment-transfer/20",
  },
  card: {
    label: "Thẻ",
    color: "var(--payment-card)",
    icon: CreditCard,
    bgColor: "bg-payment-card/10",
    borderColor: "border-payment-card/20",
  },
};

export function ChartPaymentMethods({ data, loading }: ChartPaymentMethodsProps) {
  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
    }).format(val);
  };

  const totalAmount = React.useMemo(() => {
    return data.reduce((sum, item) => sum + (item.totalAmount || 0), 0);
  }, [data]);

  const chartData = React.useMemo(() => {
    return data
      .filter((item) => item.totalAmount > 0 || item.count > 0)
      .map((item) => {
        const config = METHOD_CONFIG[item._id] || {
          label: item._id,
          color: "#6b7280",
          icon: Banknote,
          bgColor: "bg-gray-50",
          borderColor: "border-gray-200",
        };
        const percentage = totalAmount > 0 ? ((item.totalAmount / totalAmount) * 100).toFixed(1) : "0";
        return {
          name: config.label,
          key: item._id,
          amount: item.totalAmount,
          count: item.count,
          percentage: `${percentage}%`,
          color: config.color,
        };
      });
  }, [data, totalAmount]);

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-primary">Phương thức thanh toán</CardTitle>
          <CardDescription>Đang tải...</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Skeleton className="h-[180px] w-full md:col-span-1 rounded-xl" />
            <Skeleton className="h-[180px] w-full md:col-span-2 rounded-xl" />
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="transition-all hover:shadow-sm">
      <CardHeader>
        <CardTitle className="text-primary">Phương thức thanh toán</CardTitle>
        <CardDescription>
          Tỷ trọng doanh thu theo hình thức thanh toán (Tiền mặt, Chuyển khoản, Thẻ)
        </CardDescription>
      </CardHeader>
      <CardContent>
        {chartData.length === 0 ? (
          <div className="flex items-center justify-center h-[180px] text-muted-foreground">
            Chưa có số liệu thanh toán trong kỳ này
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            {/* Donut Chart */}
            <div className="md:col-span-5 h-[190px] relative flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Tooltip
                    formatter={(value: any, name: any, props: any) => [
                      `${formatCurrency(Number(value))} (${props.payload.percentage})`,
                      name,
                    ]}
                  />
                  <Pie
                    data={chartData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={80}
                    paddingAngle={4}
                    dataKey="amount"
                  >
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute flex flex-col items-center pointer-events-none">
                <span className="text-xs text-muted-foreground">Tổng thu</span>
                <span className="text-sm font-bold truncate max-w-[100px]">
                  {new Intl.NumberFormat("vi-VN", { notation: "compact", currency: "VND", style: "currency" }).format(totalAmount)}
                </span>
              </div>
            </div>

            {/* Method Breakdown Cards */}
            <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3">
              {["cash", "transfer", "card"].map((key) => {
                const config = METHOD_CONFIG[key];
                const stat = data.find((d) => d._id === key) || { totalAmount: 0, count: 0 };
                const percentage = totalAmount > 0 ? ((stat.totalAmount / totalAmount) * 100).toFixed(1) : "0";
                const Icon = config.icon;

                return (
                  <div
                    key={key}
                    className={`p-3 rounded-xl border ${config.borderColor} ${config.bgColor} flex flex-col justify-between`}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <div className="p-1.5 rounded-lg bg-background shadow-xs text-foreground">
                        <Icon className="h-4 w-4" style={{ color: config.color }} />
                      </div>
                      <span className="text-xs font-semibold">{config.label}</span>
                    </div>
                    <div>
                      <div className="text-sm font-bold" style={{ color: config.color }}>
                        {formatCurrency(stat.totalAmount)}
                      </div>
                      <div className="flex justify-between text-xs text-muted-foreground mt-1">
                        <span>{stat.count} đơn</span>
                        <span>{percentage}%</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
