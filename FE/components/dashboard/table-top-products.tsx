"use client";

import * as React from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { TopProduct } from "@/service/dashboard.service";
import { IconTrophy } from "@tabler/icons-react";

interface TableTopProductsProps {
  data: TopProduct[];
  loading?: boolean;
  period?: string;
}

export function TableTopProducts({
  data,
  loading,
  period = "month",
}: TableTopProductsProps) {
  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
    }).format(value);
  };

  const formatNumber = (value: number) => {
    return new Intl.NumberFormat("vi-VN").format(value);
  };

  if (loading) {
    return (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-5 w-24" />
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {[...Array(5)].map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col h-full transition-all hover:shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <div>
          <CardTitle className="text-lg font-semibold flex items-center gap-2 text-primary">
            <IconTrophy className="h-5 w-5 text-primary" />
            Bảng xếp hạng sản phẩm bán chạy
          </CardTitle>
          <CardDescription>
            Chi tiết số lượng và doanh thu từng sản phẩm
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex-1 pb-4">
        {data.length === 0 ? (
          <div className="flex items-center justify-center h-[240px] text-muted-foreground text-sm">
            Chưa có số liệu bán hàng trong kỳ này
          </div>
        ) : (
          <div className="rounded-lg border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  <TableHead className="w-20 text-center font-semibold">Hạng</TableHead>
                  <TableHead className="min-w-[240px] font-semibold">Tên sản phẩm</TableHead>
                  <TableHead className="text-right w-40 font-semibold">Số lượng đã bán</TableHead>
                  <TableHead className="text-right w-52 font-semibold">Doanh thu đóng góp</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((product, index) => {
                  const rank = index + 1;
                  let rankBadge;
                  if (rank === 1) {
                    rankBadge = (
                      <div className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-primary text-primary-foreground font-bold text-xs shadow-xs">
                        1
                      </div>
                    );
                  } else if (rank === 2) {
                    rankBadge = (
                      <div className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-primary/20 text-primary font-bold text-xs border border-primary/30 shadow-xs">
                        2
                      </div>
                    );
                  } else if (rank === 3) {
                    rankBadge = (
                      <div className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-primary/10 text-primary font-semibold text-xs border border-primary/20 shadow-xs">
                        3
                      </div>
                    );
                  } else {
                    rankBadge = (
                      <div className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-muted/60 text-muted-foreground font-medium text-xs">
                        {rank}
                      </div>
                    );
                  }

                  return (
                    <TableRow key={product._id || index} className="hover:bg-muted/30 transition-colors">
                      <TableCell className="text-center">{rankBadge}</TableCell>
                      <TableCell className="font-medium text-foreground">
                        {product.productName}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatNumber(product.totalQuantity)}
                      </TableCell>
                      <TableCell className="text-right font-semibold text-primary tabular-nums">
                        {formatCurrency(product.totalRevenue)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
