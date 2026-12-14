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
import { Loader2, Search, ChevronLeft, ChevronRight } from "lucide-react";
import stockService, {
  StockMovement,
  StockMovementType,
  Pagination,
} from "@/service/stock.service";
import { formatCurrency } from "@/utils/format.utils";

const TYPE_META: Record<
  StockMovementType,
  { label: string; className: string }
> = {
  import: {
    label: "Nhập hàng",
    className: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400",
  },
  sale: {
    label: "Bán hàng",
    className: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
  },
  return: {
    label: "Trả hàng",
    className: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400",
  },
  adjustment: {
    label: "Kiểm kho",
    className: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
  },
};

interface StockMovementsTabProps {
  branchId?: string;
  isAdmin: boolean;
  refreshKey?: number;
}

export function StockMovementsTab({
  branchId,
  isAdmin,
  refreshKey = 0,
}: StockMovementsTabProps) {
  const [data, setData] = React.useState<StockMovement[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [typeFilter, setTypeFilter] = React.useState<string>("all");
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
  }, [branchId, typeFilter]);

  const fetchMovements = React.useCallback(async () => {
    try {
      setLoading(true);
      const res = await stockService.getMovements({
        branchId: branchId || undefined,
        type: typeFilter !== "all" ? (typeFilter as StockMovementType) : undefined,
        search: debouncedSearch || undefined,
        page: pagination.page,
        limit: pagination.limit,
      });
      setData(res.data || []);
      if (res.pagination) {
        setPagination(res.pagination);
      }
    } catch (error) {
      console.error("Failed to fetch stock movements:", error);
    } finally {
      setLoading(false);
    }
  }, [branchId, typeFilter, debouncedSearch, pagination.page, pagination.limit]);

  React.useEffect(() => {
    fetchMovements();
  }, [fetchMovements, refreshKey]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Tìm sản phẩm, mã chứng từ, ghi chú..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-full sm:w-[180px]">
            <SelectValue placeholder="Loại biến động" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tất cả loại</SelectItem>
            <SelectItem value="import">Nhập hàng</SelectItem>
            <SelectItem value="sale">Bán hàng</SelectItem>
            <SelectItem value="return">Trả hàng</SelectItem>
            <SelectItem value="adjustment">Kiểm kho</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Thời gian</TableHead>
              {isAdmin && <TableHead>Chi nhánh</TableHead>}
              <TableHead>Sản phẩm</TableHead>
              <TableHead>Loại</TableHead>
              <TableHead className="text-right">Số lượng</TableHead>
              <TableHead className="text-right">Đơn giá vốn</TableHead>
              <TableHead>Chứng từ</TableHead>
              <TableHead>Người thực hiện</TableHead>
              <TableHead>Ghi chú</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={isAdmin ? 9 : 8} className="h-32 text-center">
                  <Loader2 className="h-6 w-6 animate-spin mx-auto text-muted-foreground" />
                </TableCell>
              </TableRow>
            ) : data.length === 0 ? (
              <TableRow>
                <TableCell colSpan={isAdmin ? 9 : 8} className="h-24 text-center text-muted-foreground">
                  Chưa có ghi nhận sổ kho nào
                </TableCell>
              </TableRow>
            ) : (
              data.map((m) => {
                const meta = TYPE_META[m.type] || { label: m.type, className: "" };
                const branchName =
                  typeof m.branchId === "object" ? m.branchId?.branchName : "—";
                const productName =
                  m.productName ||
                  (typeof m.productId === "object" ? m.productId?.name : "—");
                const actorName =
                  typeof m.createdBy === "object"
                    ? m.createdBy?.name || m.createdBy?.userName
                    : "—";
                return (
                  <TableRow key={m._id}>
                    <TableCell className="whitespace-nowrap text-xs">
                      {format(new Date(m.createdAt), "dd/MM/yyyy HH:mm")}
                    </TableCell>
                    {isAdmin && <TableCell>{branchName}</TableCell>}
                    <TableCell className="font-medium">{productName}</TableCell>
                    <TableCell>
                      <Badge variant="secondary" className={meta.className}>
                        {meta.label}
                      </Badge>
                    </TableCell>
                    <TableCell
                      className={`text-right font-semibold ${
                        m.qty > 0 ? "text-emerald-600" : "text-destructive"
                      }`}
                    >
                      {m.qty > 0 ? `+${m.qty}` : m.qty}
                    </TableCell>
                    <TableCell className="text-right text-sm">
                      {m.unitCost != null ? formatCurrency(Math.round(m.unitCost)) : "—"}
                    </TableCell>
                    <TableCell className="text-xs font-mono">
                      {m.refCode || "—"}
                    </TableCell>
                    <TableCell className="text-sm">{actorName}</TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-[200px] truncate">
                      {m.note || "—"}
                    </TableCell>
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
            Trang {pagination.page} / {pagination.totalPages} ({pagination.total} dòng)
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
