"use client";

import * as React from "react";
import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AlertTriangle, Loader2, Search, ChevronLeft, ChevronRight } from "lucide-react";
import stockService, {
  PriceHistoryItem,
  Pagination,
} from "@/service/stock.service";
import { formatCurrency } from "@/utils/format.utils";

interface PriceHistoryTabProps {
  branchId?: string;
  isAdmin: boolean;
  refreshKey?: number;
}

export function PriceHistoryTab({
  branchId,
  isAdmin,
  refreshKey = 0,
}: PriceHistoryTabProps) {
  const [data, setData] = React.useState<PriceHistoryItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [pagination, setPagination] = React.useState<Pagination>({
    page: 1,
    limit: 15,
    total: 0,
    totalPages: 0,
  });

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPagination((prev) => ({ ...prev, page: 1 }));
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  React.useEffect(() => {
    setPagination((prev) => ({ ...prev, page: 1 }));
  }, [branchId]);

  const fetchHistory = React.useCallback(async () => {
    try {
      setLoading(true);
      const res = await stockService.getPriceHistory({
        branchId: branchId || undefined,
        search: debouncedSearch || undefined,
        page: pagination.page,
        limit: pagination.limit,
      });
      setData(res.data || []);
      if (res.pagination) {
        setPagination(res.pagination);
      }
    } catch (error) {
      console.error("Failed to fetch price history:", error);
    } finally {
      setLoading(false);
    }
  }, [branchId, debouncedSearch, pagination.page, pagination.limit]);

  React.useEffect(() => {
    fetchHistory();
  }, [fetchHistory, refreshKey]);

  return (
    <div className="flex flex-col gap-4">
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Tìm theo tên hoặc mã sản phẩm..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Thời điểm đổi</TableHead>
              {isAdmin && <TableHead>Chi nhánh</TableHead>}
              <TableHead>Sản phẩm</TableHead>
              <TableHead className="text-right">Giá cũ</TableHead>
              <TableHead className="text-right">Giá mới</TableHead>
              <TableHead className="text-right">Giá vốn lúc đổi</TableHead>
              <TableHead>Người đổi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={isAdmin ? 7 : 6} className="h-32 text-center">
                  <Loader2 className="h-6 w-6 animate-spin mx-auto text-muted-foreground" />
                </TableCell>
              </TableRow>
            ) : data.length === 0 ? (
              <TableRow>
                <TableCell colSpan={isAdmin ? 7 : 6} className="h-24 text-center text-muted-foreground">
                  Chưa có lịch sử thay đổi giá bán
                </TableCell>
              </TableRow>
            ) : (
              data.map((item) => {
                const branchName =
                  typeof item.branchId === "object" ? item.branchId?.branchName : "—";
                const productName =
                  item.productName ||
                  (typeof item.productId === "object" ? item.productId?.name : "—");
                const actorName =
                  typeof item.changedBy === "object"
                    ? item.changedBy?.name || item.changedBy?.userName
                    : "—";
                return (
                  <TableRow key={item._id}>
                    <TableCell className="whitespace-nowrap text-xs">
                      {format(new Date(item.changedAt || item.createdAt), "dd/MM/yyyy HH:mm")}
                    </TableCell>
                    {isAdmin && <TableCell>{branchName}</TableCell>}
                    <TableCell className="font-medium">{productName}</TableCell>
                    <TableCell className="text-right text-muted-foreground">
                      {item.oldPrice != null ? formatCurrency(item.oldPrice) : "Chưa đặt"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5 font-semibold text-primary">
                        <span>{formatCurrency(item.newPrice)}</span>
                        {item.isBelowCost && (
                          <Badge
                            variant="secondary"
                            className="bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300 text-[10px] gap-1"
                          >
                            <AlertTriangle className="h-3 w-3" />
                            Dưới vốn
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right text-sm text-muted-foreground">
                      {item.avgCostAtChange != null && item.avgCostAtChange > 0
                        ? formatCurrency(Math.round(item.avgCostAtChange))
                        : "—"}
                    </TableCell>
                    <TableCell className="text-sm">{actorName}</TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            Trang {pagination.page} / {pagination.totalPages} ({pagination.total} lần đổi giá)
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page <= 1}
              onClick={() => setPagination((p) => ({ ...p, page: p.page - 1 }))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPagination((p) => ({ ...p, page: p.page + 1 }))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
