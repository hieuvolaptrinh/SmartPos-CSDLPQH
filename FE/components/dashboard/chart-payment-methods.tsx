"use client";

import * as React from "react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Banknote, CreditCard, Smartphone } from "lucide-react";
import { PaymentMethodStats } from "@/service/dashboard.service";
import { formatSmartCurrency } from "@/utils/number.utils";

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
    <Card className="flex flex-col h-full transition-all hover:shadow-sm">
      <CardHeader>
        <CardTitle className="text-primary">Phương thức thanh toán</CardTitle>
        <CardDescription>
          Tỷ trọng doanh thu theo hình thức thanh toán (Tiền mặt, Chuyển khoản, Thẻ)
        </CardDescription>
      </CardHeader>
      <CardContent className="flex-1 flex flex-col justify-center">
        {chartData.length === 0 ? (
          <div className="flex items-center justify-center h-[180px] text-muted-foreground">
            Chưa có số liệu thanh toán trong kỳ này
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Donut Chart */}
            <div className="lg:col-span-4 h-[200px] relative flex items-center justify-center">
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
              <div className="absolute flex flex-col items-center pointer-events-none text-center">
                <span className="text-xs text-muted-foreground font-medium">Tổng thu</span>
                <span className="text-sm sm:text-base font-semibold tracking-tight text-foreground">
                  {formatSmartCurrency(totalAmount)}
                </span>
              </div>
            </div>

            {/* Method Breakdown Cards */}
            <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
              {["cash", "transfer", "card"].map((key) => {
                const config = METHOD_CONFIG[key];
                const stat = data.find((d) => d._id === key) || { totalAmount: 0, count: 0 };
                const percentage = totalAmount > 0 ? ((stat.totalAmount / totalAmount) * 100).toFixed(1) : "0";
                const Icon = config.icon;

                return (
                  <div
                    key={key}
                    className={`p-3.5 sm:p-4 rounded-xl border ${config.borderColor} ${config.bgColor} flex flex-col justify-between gap-3 transition-shadow hover:shadow-xs`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="p-1.5 rounded-lg bg-background shadow-xs text-foreground shrink-0">
                          <Icon className="h-4 w-4" style={{ color: config.color }} />
                        </div>
                        <span className="text-xs sm:text-sm font-semibold truncate">{config.label}</span>
                      </div>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-background/80 shadow-xs shrink-0" style={{ color: config.color }}>
                        {percentage}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="text-base sm:text-lg font-semibold tracking-tight tabular-nums" style={{ color: config.color }}>
                        {formatCurrency(stat.totalAmount)}
                      </div>
                      <div className="text-xs text-muted-foreground flex items-center justify-between">
                        <span>Số lượng</span>
                        <span className="font-medium text-foreground">{stat.count.toLocaleString("vi-VN")} đơn</span>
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
