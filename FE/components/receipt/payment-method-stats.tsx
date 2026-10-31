"use client";

import { Card } from "@/components/ui/card";
import { formatCurrency } from "@/utils/format.utils";
import { Banknote, CreditCard, Smartphone } from "lucide-react";
import { cn } from "@/lib/utils";

interface PaymentMethodStatsProps {
  cashCount: number;
  cashAmount: number;
  transferCount: number;
  transferAmount: number;
  cardCount?: number;
  cardAmount?: number;
  className?: string;
}

export function PaymentMethodStats({
  cashCount,
  cashAmount,
  transferCount,
  transferAmount,
  cardCount = 0,
  cardAmount = 0,
  className,
}: PaymentMethodStatsProps) {
  const mainStats = [
    {
      label: "Tiền mặt",
      count: cashCount,
      amount: cashAmount,
      icon: Banknote,
      iconBg: "bg-emerald-500/10",
      iconColor: "text-emerald-600 dark:text-emerald-400",
      amountColor: "text-emerald-600 dark:text-emerald-400",
      badgeClass: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    },
    {
      label: "Chuyển khoản",
      count: transferCount,
      amount: transferAmount,
      icon: Smartphone,
      iconBg: "bg-primary/10",
      iconColor: "text-primary",
      amountColor: "text-primary",
      badgeClass: "bg-primary/10 text-primary",
    },
  ];

  const hasCardPayment = cardCount > 0 || cardAmount > 0;

  return (
    <div className={cn("space-y-2", className)}>
      {/* Main payment methods - Cash and Transfer */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {mainStats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card
              key={stat.label}
              className="py-3 px-4 gap-0 border border-border bg-card shadow-[0_1px_3px_0_rgb(0_0_0/0.06),0_1px_2px_-1px_rgb(0_0_0/0.04)] hover:shadow-md transition-shadow rounded-xl"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={cn(
                      "h-8 w-8 rounded-lg flex items-center justify-center shrink-0",
                      stat.iconBg,
                      stat.iconColor
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-muted-foreground truncate">
                      {stat.label}
                    </p>
                    <span className={cn("inline-block text-[11px] font-medium px-1.5 py-0.5 rounded-md mt-0.5", stat.badgeClass)}>
                      {stat.count} đơn
                    </span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className={cn("text-base sm:text-lg font-semibold tabular-nums tracking-tight", stat.amountColor)}>
                    {formatCurrency(stat.amount)}
                  </p>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Card payment - shown separately if exists */}
      {hasCardPayment && (
        <Card className="py-3 px-4 gap-0 border border-border bg-card shadow-[0_1px_3px_0_rgb(0_0_0/0.06),0_1px_2px_-1px_rgb(0_0_0/0.04)] hover:shadow-md transition-shadow rounded-xl">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                <CreditCard className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground truncate">
                  Thẻ / Khác
                </p>
                <span className="inline-block text-[11px] font-medium px-1.5 py-0.5 rounded-md mt-0.5 bg-purple-500/10 text-purple-700 dark:text-purple-300">
                  {cardCount} đơn
                </span>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-base sm:text-lg font-semibold tabular-nums tracking-tight text-purple-600 dark:text-purple-400">
                {formatCurrency(cardAmount)}
              </p>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
