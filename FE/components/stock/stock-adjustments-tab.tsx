"use client";

import * as React from "react";
import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Loader2, Search, ChevronLeft, ChevronRight, History } from "lucide-react";
import stockService, {
  AdjustmentReason,
  StockAdjustment,
} from "@/service/stock.service";
import { ADJUSTMENT_REASON_LABELS } from "./stock-adjustment-dialog";

interface StockAdjustmentsTabProps {
  branchId?: string;
  isAdmin: boolean;
  refreshKey?: number;
}

export function StockAdjustmentsTab({
  branchId,
  isAdmin,
  refreshKey = 0,
}: StockAdjustmentsTabProps) {
  const [items, setItems] = React.useState<StockAdjustment[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [reason, setReason] = React.useState<string>("all");
  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);
  const [total, setTotal] = React.useState(0);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  React.useEffect(() => {
    setPage(1);
  }, [branchId, reason]);

  const fetchHistory = React.useCallback(async () => {
    try {
      setLoading(true);
      const res = await stockService.getAdjustments({
        branchId: branchId && branchId !== "all" ? branchId : undefined,
        reason: reason !== "all" ? (reason as AdjustmentReason) : undefined,
        search: debouncedSearch || undefined,
        page,
        limit: 20,
      });
      setItems(res.data || []);
      setTotal(res.pagination?.total || 0);
      setTotalPages(Math.max(1, res.pagination?.totalPages || 1));
    } catch (error) {
      console.error("Failed to fetch stock adjustments:", error);
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [branchId, reason, debouncedSearch, page]);

  React.useEffect(() => {
    fetchHistory();
  }, [fetchHistory, refreshKey]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên sản phẩm, mã hoặc ghi chú..."
            className="pl-8"
          />
        </div>
        <div className="flex items-center gap-2">
          <Select value={reason} onValueChange={setReason}>
            <SelectTrigger className="w-full sm:w-[200px]">
              <SelectValue placeholder="Lọc theo lý do" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả lý do</SelectItem>
              {(Object.keys(ADJUSTMENT_REASON_LABELS) as AdjustmentReason[]).map(
                (key) => (
                  <SelectItem key={key} value={key}>
                    {ADJUSTMENT_REASON_LABELS[key]}
                  </SelectItem>
                )
              )}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Thời gian</TableHead>
              {isAdmin && <TableHead>Chi nhánh</TableHead>}
              <TableHead>Sản phẩm</TableHead>
              <TableHead className="text-right">Tồn cũ → Mới</TableHead>
              <TableHead className="text-right">Chênh lệch</TableHead>
              <TableHead>Lý do</TableHead>
              <TableHead>Ghi chú</TableHead>
              <TableHead>Người thực hiện</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={isAdmin ? 8 : 7} className="h-32 text-center">
                  <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={isAdmin ? 8 : 7}
                  className="h-32 text-center text-muted-foreground"
                >
                  <div className="flex flex-col items-center gap-1">
                    <History className="h-6 w-6 opacity-50" />
                    <span>Chưa có lịch sử kiểm kho / điều chỉnh tồn kho</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              items.map((adj) => {
                const branchName =
                  typeof adj.branchId === "object"
                    ? adj.branchId?.branchName
                    : "---";
                const productName =
                  adj.productName ||
                  (typeof adj.productId === "object" ? adj.productId?.name : "---");
                const productCode =
                  adj.productCode ||
                  (typeof adj.productId === "object" ? adj.productId?.barcode : "");
                const userName =
                  typeof adj.adjustedBy === "object"
                    ? adj.adjustedBy?.name || adj.adjustedBy?.userName
                    : "---";

                return (
                  <TableRow key={adj._id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {adj.createdAt
                        ? format(new Date(adj.createdAt), "dd/MM/yyyy HH:mm")
                        : "---"}
                    </TableCell>
                    {isAdmin && (
                      <TableCell className="text-sm">{branchName}</TableCell>
                    )}
                    <TableCell>
                      <div className="font-medium text-sm">{productName}</div>
                      {productCode && (
                        <div className="text-xs text-muted-foreground">
                          {productCode}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-sm whitespace-nowrap">
                      <span className="text-muted-foreground">
                        {adj.previousStock}
                      </span>{" "}
                      → <span className="font-semibold">{adj.newStock}</span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      <Badge
                        variant={adj.difference >= 0 ? "default" : "destructive"}
                        className={
                          adj.difference >= 0
                            ? "bg-emerald-600 hover:bg-emerald-600"
                            : ""
                        }
                      >
                        {adj.difference > 0 ? `+${adj.difference}` : adj.difference}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {ADJUSTMENT_REASON_LABELS[adj.reason] || adj.reason}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-[220px] truncate text-sm text-muted-foreground">
                      {adj.sourceReceiptCode && <div>Phiếu nhập {adj.sourceReceiptCode}</div>}
                      {adj.note || "—"}
                    </TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      {userName}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {total > 0 && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>Tổng cộng {total} lượt điều chỉnh</span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || loading}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span>
              Trang {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || loading}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
