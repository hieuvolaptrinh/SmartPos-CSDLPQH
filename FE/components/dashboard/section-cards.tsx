import * as React from "react";
import {
  IconCurrencyDollar,
  IconFileInvoice,
  IconPackage,
  IconShoppingCart,
  IconTrendingUp,
} from "@tabler/icons-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Skeleton } from "@/components/ui/skeleton";
import { DashboardSummary } from "@/service/dashboard.service";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatSmartCurrency, formatNumber, formatDetailedCurrency } from "@/utils/number.utils";

interface SectionCardsProps {
  stats?: DashboardSummary;
  loading?: boolean;
  period?: string;
  onPeriodChange?: (period: string) => void;
}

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

export function SectionCards({ stats, loading, period = "month", onPeriodChange }: SectionCardsProps) {
  const periodLabel = periodLabels[period] || "Tháng này";
  
  const [openTooltips, setOpenTooltips] = React.useState<Record<number, boolean>>({});

  const toggleTooltip = (index: number) => {
    setOpenTooltips(prev => ({
      ...prev,
      [index]: !prev[index]
    }));
  };

  const closeTooltip = (index: number) => {
    setOpenTooltips(prev => ({
      ...prev,
      [index]: false
    }));
  };

  const openTooltip = (index: number) => {
    setOpenTooltips(prev => ({
      ...prev,
      [index]: true
    }));
  };

  const grossProfit = stats?.grossProfit || 0;
  const totalCogs = stats?.totalCostOfGoodsSold || 0;
  const profitMargin = stats?.profitMargin ?? 0;

  const cards = [
    {
      title: "Tổng doanh thu",
      value: formatSmartCurrency(stats?.revenue || 0),
      rawValue: stats?.revenue || 0,
      subtitle: `Doanh thu ${periodLabel.toLowerCase()}`,
      icon: IconCurrencyDollar,
      iconBg: "bg-primary/10",
      iconColor: "text-primary",
      showTooltip: true,
      tooltipDetail: null as string | null,
    },
    {
      title: "Lợi nhuận gộp",
      value: formatSmartCurrency(grossProfit),
      rawValue: grossProfit,
      subtitle: `Biên LN ${profitMargin}% • Giá vốn ${formatSmartCurrency(totalCogs)}`,
      icon: IconTrendingUp,
      iconBg: grossProfit >= 0 ? "bg-emerald-500/10" : "bg-destructive/10",
      iconColor: grossProfit >= 0 ? "text-emerald-600" : "text-destructive",
      showTooltip: true,
      tooltipDetail: `Giá vốn: ${formatDetailedCurrency(totalCogs)}`,
    },
    {
      title: "Số lượng hóa đơn",
      value: formatNumber(stats?.totalOrders || 0),
      rawValue: stats?.totalOrders || 0,
      subtitle: `Hóa đơn ${periodLabel.toLowerCase()}`,
      icon: IconFileInvoice,
      iconBg: "bg-primary/10",
      iconColor: "text-primary",
      showTooltip: false,
      tooltipDetail: null as string | null,
    },
    {
      title: "Chi phí nhập hàng",
      value: formatSmartCurrency(stats?.totalImportCost || 0),
      rawValue: stats?.totalImportCost || 0,
      subtitle: `${formatNumber(stats?.totalImportReceipts || 0)} phiếu nhập ${periodLabel.toLowerCase()}`,
      icon: IconShoppingCart,
      iconBg: "bg-primary/10",
      iconColor: "text-primary",
      showTooltip: true,
      tooltipDetail: null as string | null,
    },
    {
      title: "Tổng sản phẩm",
      value: formatNumber(stats?.totalProducts || 0),
      rawValue: stats?.totalProducts || 0,
      subtitle: "Số lượng sản phẩm trong hệ thống",
      icon: IconPackage,
      iconBg: "bg-primary/10",
      iconColor: "text-primary",
      showTooltip: false,
      tooltipDetail: null as string | null,
    },
  ];

  if (loading) {
    return (
      <div className="px-4 lg:px-6">
        <div className="flex items-center justify-between mb-4">
          <Skeleton className="h-5 w-32" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {[...Array(5)].map((_, index) => (
            <Card key={index} className="@container/card py-3.5 px-4 gap-1.5">
              <CardHeader className="flex flex-row items-center justify-between p-0 pb-1">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-7 w-7 rounded-lg" />
              </CardHeader>
              <CardContent className="p-0">
                <Skeleton className="h-7 w-32 mb-1" />
                <Skeleton className="h-3 w-24" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 lg:px-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold">Tổng quan chỉ số</h2>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {cards.map((card, index) => {
          const shouldShowTooltip =
            card.showTooltip && (Math.abs(card.rawValue) >= 1_000 || Boolean(card.tooltipDetail));
          const isOpen = openTooltips[index] || false;
          
          const valueDisplay = (
            <div className="text-2xl font-semibold tabular-nums">
              {card.value}
            </div>
          );

          return (
            <Card key={index} className="@container/card transition-all hover:shadow-md py-3.5 px-4 gap-1.5">
              <CardHeader className="flex flex-row items-center justify-between p-0 pb-1">
                <CardTitle className="text-xs sm:text-sm font-medium text-muted-foreground">
                  {card.title}
                </CardTitle>
                <div className={`p-1.5 rounded-lg ${card.iconBg} flex items-center justify-center shrink-0`}>
                  <card.icon className={`h-4 w-4 ${card.iconColor}`} />
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {shouldShowTooltip ? (
                  <TooltipProvider>
                    <Tooltip open={isOpen} onOpenChange={(open) => setOpenTooltips(prev => ({ ...prev, [index]: open }))}>
                      <TooltipTrigger asChild>
                        <div 
                          className="cursor-pointer"
                          onClick={() => toggleTooltip(index)}
                          onMouseEnter={() => openTooltip(index)}
                          onMouseLeave={() => closeTooltip(index)}
                        >
                          {valueDisplay}
                        </div>
                      </TooltipTrigger>
                      <TooltipContent side="top">
                        <p className="font-semibold">{formatDetailedCurrency(card.rawValue)}</p>
                        {card.tooltipDetail && (
                          <p className="text-xs opacity-90">{card.tooltipDetail}</p>
                        )}
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                ) : (
                  valueDisplay
                )}
                <p className="text-[11px] sm:text-xs text-muted-foreground mt-1">
                  {card.subtitle}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
