"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, ArrowRight } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { LowStockProduct } from "@/service/dashboard.service";

interface TableLowStockAlertProps {
  data: LowStockProduct[];
  loading?: boolean;
  showBranch?: boolean;
}

export function TableLowStockAlert({
  data,
  loading = false,
  showBranch = false,
}: TableLowStockAlertProps) {
  if (loading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-4 w-64" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-[180px] w-full" />
        </CardContent>
      </Card>
    );
  }

  const outOfStockCount = data.filter((item) => item.stock <= 0).length;

  return (
    <Card className={data.length > 0 ? "border-orange-200 dark:border-orange-900/50" : ""}>
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
            <AlertTriangle
              className={`h-5 w-5 ${
                data.length > 0 ? "text-orange-500" : "text-emerald-600"
              }`}
            />
            <span>Cảnh báo hàng sắp hết</span>
            {data.length > 0 && (
              <Badge variant="destructive" className="ml-1">
                {data.length} mặt hàng
              </Badge>
            )}
          </CardTitle>
          <CardDescription>
            {data.length > 0
              ? `Có ${outOfStockCount} sản phẩm hết hàng và ${
                  data.length - outOfStockCount
                } sản phẩm dưới định mức tồn tối thiểu`
              : "Tất cả sản phẩm đang ở mức tồn kho an toàn"}
          </CardDescription>
        </div>
        {data.length > 0 && (
          <Button asChild size="sm" variant="outline" className="w-fit">
            <Link href="/trang-quan-ly/nhap-hang/tao-moi">
              Nhập hàng ngay
              <ArrowRight className="ml-1.5 h-4 w-4" />
            </Link>
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-5 w-5" />
            <span>Không có sản phẩm nào dưới định mức tồn kho tối thiểu.</span>
          </div>
        ) : (
          <div className="rounded-md border overflow-x-auto max-h-[320px] overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sản phẩm</TableHead>
                  {showBranch && <TableHead>Chi nhánh</TableHead>}
                  <TableHead className="text-right">Tồn hiện tại</TableHead>
                  <TableHead className="text-right">Định mức tối thiểu</TableHead>
                  <TableHead className="text-right">Trạng thái</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((item, idx) => {
                  const isOut = item.stock <= 0;
                  return (
                    <TableRow key={item._id || `${item.productId}-${idx}`}>
                      <TableCell>
                        <div className="font-medium text-sm">
                          {item.productName}
                        </div>
                        {(item.barcode || item.productCode) && (
                          <div className="text-xs text-muted-foreground">
                            {item.barcode || item.productCode}
                          </div>
                        )}
                      </TableCell>
                      {showBranch && (
                        <TableCell className="text-sm text-muted-foreground">
                          {item.branchName || "---"}
                        </TableCell>
                      )}
                      <TableCell className="text-right tabular-nums font-semibold">
                        <span className={isOut ? "text-destructive" : "text-orange-600"}>
                          {item.stock}
                        </span>{" "}
                        <span className="text-xs font-normal text-muted-foreground">
                          {item.unit || ""}
                        </span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-sm text-muted-foreground">
                        {item.minStock}
                      </TableCell>
                      <TableCell className="text-right">
                        {isOut ? (
                          <Badge variant="destructive">Hết hàng</Badge>
                        ) : (
                          <Badge
                            variant="secondary"
                            className="bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400"
                          >
                            Sắp hết
                          </Badge>
                        )}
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
