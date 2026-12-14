"use client";

import * as React from "react";
import {
  CommonTable,
  ServerPagination,
} from "@/components/common/common-table";
import {
  BranchProduct as IBranchProduct,
  BranchProductStats,
} from "@/service/stock.service";
import { ColumnDef, VisibilityState } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { RowActions } from "@/components/common/row-actions";
import { ProductDetailModal } from "@/components/product";
import { format } from "date-fns";
import stockService from "@/service/stock.service";
import branchService, { Branch } from "@/service/branch.service";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Package,
  LayoutGrid,
  AlertTriangle,
  Boxes,
  ChartBar,
  Download,
  Loader2,
  ClipboardCheck,
  History,
  Tag,
  BookOpen,
  BadgeDollarSign,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StockAdjustmentDialog } from "@/components/stock/stock-adjustment-dialog";
import { StockAdjustmentsTab } from "@/components/stock/stock-adjustments-tab";
import { SalePriceDialog } from "@/components/stock/sale-price-dialog";
import { StockMovementsTab } from "@/components/stock/stock-movements-tab";
import { PriceHistoryTab } from "@/components/stock/price-history-tab";
import exportService from "@/service/export.service";
import { formatCurrency } from "@/utils/format.utils";
import { StatsCard } from "@/components/common/stats-card";
import { Button } from "@/components/ui/button";
import { ProductBarcode } from "@/components/common/product-barcode";
import { useIsMobile } from "@/hooks/useIsMobile";
import { cn } from "@/lib/utils";

export default function Page() {
  return <ProtectedRoute allowedRoles={["admin", "manager"]}><InventoryPage /></ProtectedRoute>;
}

function InventoryPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const isManager = user?.role === "manager";
  const isMobile = useIsMobile();

  // Data state
  const [data, setData] = React.useState<IBranchProduct[]>([]);
  const [branches, setBranches] = React.useState<Branch[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [stats, setStats] = React.useState<BranchProductStats>({
    totalItems: 0,
    totalQuantity: 0,
    lowStockCount: 0,
  });

  // Filter state
  const [filterBranchId, setFilterBranchId] = React.useState("all");
  const [filterLowStock, setFilterLowStock] = React.useState<string>("all");
  const [searchTerm, setSearchTerm] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [showStats, setShowStats] = React.useState(true);

  // Pagination state
  const [pagination, setPagination] = React.useState<ServerPagination>({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });

  // Modal state
  const [selectedItem, setSelectedItem] = React.useState<IBranchProduct | null>(
    null,
  );
  const [isDetailOpen, setIsDetailOpen] = React.useState(false);
  const [adjustingItem, setAdjustingItem] = React.useState<IBranchProduct | null>(null);
  const [isAdjustOpen, setIsAdjustOpen] = React.useState(false);
  const [pricingItem, setPricingItem] = React.useState<IBranchProduct | null>(null);
  const [isPriceDialogOpen, setIsPriceDialogOpen] = React.useState(false);
  const [adjustmentRefreshKey, setAdjustmentRefreshKey] = React.useState(0);
  // Excel export state
  const [isExporting, setIsExporting] = React.useState(false);
  const requestVersion = React.useRef(0);

  // Column visibility state
  const [columnVisibility, setColumnVisibility] =
    React.useState<VisibilityState>({
      "productId.categoryId": false,
      "productId.unit": false,
      minStock: false,
    });

  // Debounce search
  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPagination((prev) => ({ ...prev, page: 1 }));
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Reset page when filter changes
  React.useEffect(() => {
    setPagination((prev) => ({ ...prev, page: 1 }));
  }, [filterBranchId, filterLowStock]);

  // Fetch data
  const fetchData = React.useCallback(async () => {
    if (!user) return;
    const currentRequest = ++requestVersion.current;

    try {
      setLoading(true);

      const effectiveBranchId = isAdmin
        ? filterBranchId === "all" ? undefined : filterBranchId
        : user.branchId;

      const params = {
        search: debouncedSearch || undefined,
        page: pagination.page,
        limit: pagination.limit,
        lowStockOnly: filterLowStock === "low",
      };

      const stockPromise = effectiveBranchId
        ? stockService.getByBranch(effectiveBranchId, params)
        : stockService.getAggregatedByProduct(params);

      const [res, statsRes] = await Promise.all([
        stockPromise,
        stockService.getStats(effectiveBranchId),
      ]);

      if (currentRequest !== requestVersion.current) return;
      if (res.data) setData(res.data);
      if (res.pagination) {
        setPagination((prev) => ({
          ...prev,
          total: res.pagination!.total,
          totalPages: res.pagination!.totalPages,
        }));
      }
      if (statsRes.data) setStats(statsRes.data);
    } catch (error) {
      if (currentRequest !== requestVersion.current) return;
      console.error(error);
      toast.error("Không thể tải dữ liệu tồn kho");
    } finally {
      if (currentRequest === requestVersion.current) setLoading(false);
    }
  }, [
    isAdmin,
    filterBranchId,
    debouncedSearch,
    pagination.page,
    pagination.limit,
    filterLowStock,
    user,
  ]);

  React.useEffect(() => {
    if (isAdmin) branchService.getAll().then(response => setBranches(response.data || []))
      .catch(() => toast.error("Không thể tải danh sách chi nhánh"));
  }, [isAdmin]);

  React.useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Handlers
  const handleView = (item: IBranchProduct) => {
    setSelectedItem(item);
    setIsDetailOpen(true);
  };

  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      let blob: Blob;
      const timestamp = format(new Date(), "yyyyMMdd-HHmm");
      let filename = `danh-sach-san-pham-${timestamp}.xlsx`;

      const effectiveBranchId = isAdmin
        ? filterBranchId === "all" ? undefined : filterBranchId
        : user?.branchId;

      const exportFilters = {
        search: debouncedSearch || undefined,
        lowStockOnly: filterLowStock === "low",
      };

      if (effectiveBranchId) {
        blob = await exportService.exportStockByBranch(effectiveBranchId, exportFilters);
        const branchObj = branches.find((b) => b._id === effectiveBranchId);
        const branchName = branchObj ? branchObj.branchName.toLowerCase().replace(/\s+/g, "-") : "chi-nhanh";
        filename = `ton-kho-${branchName}-${timestamp}.xlsx`;
      } else {
        blob = await exportService.exportAggregatedStock(exportFilters);
      }

      exportService.downloadBlob(blob, filename);
      toast.success("Xuất file Excel thành công!");
    } catch (error: any) {
      console.error("Export error:", error);
      toast.error(error.message || "Xuất file Excel thất bại");
    } finally {
      setIsExporting(false);
    }
  };

  const showBranchCountColumn = isAdmin && filterBranchId === "all";

  const columns = React.useMemo<ColumnDef<IBranchProduct>[]>(
    () => [
      {
        accessorKey: "productId",
        header: "Sản phẩm",
        cell: ({ row }) => {
          const product = row.original.productId;
          const imageUrl = product?.images?.[0] || product?.image;
          return (
            <div className="flex items-start gap-3 min-w-[220px] max-w-[350px]">
              {imageUrl ? (
                <img
                  src={imageUrl}
                  alt=""
                  className="w-10 h-10 rounded object-cover flex-shrink-0"
                />
              ) : (
                <div className="w-10 h-10 bg-muted rounded flex items-center justify-center flex-shrink-0">
                  <Package className="h-4 w-4 text-muted-foreground" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm leading-tight whitespace-normal break-words">
                  {product?.name || "N/A"}
                </p>
              </div>
            </div>
          );
        },
        enableHiding: false,
        size: 300,
      },
      {
        id: "productId.barcode",
        accessorFn: (row) => row.productId?.barcode,
        header: "Mã vạch (ID)",
        cell: ({ row }) => {
          const barcode = row.original.productId?.barcode || row.original.productCode;
          return (
            <div className="flex items-center">
              <ProductBarcode
                value={barcode}
                width={1.5}
                height={40}
                fontSize={12}
                margin={5}
                displayValue={true}
              />
            </div>
          );
        },
        size: 150,
      },
      {
        id: "productId.categoryId",
        accessorFn: (row) => row.productId?.categoryId,
        header: "Loại sản phẩm",
        cell: ({ row }) => {
          const category = row.original.productId?.categoryId;
          let categoryName = "—";

          if (category) {
            if (typeof category === "object" && category?.name) {
              categoryName = category.name;
            } else if (typeof category === "string") {
              // Fallback: if it's just an ID string
              categoryName = category;
            }
          }

          return <Badge variant="outline">{categoryName}</Badge>;
        },
      },
      {
        id: "productId.unit",
        accessorFn: (row) => row.productId?.unit,
        header: "Đơn vị",
        cell: ({ row }) => {
          const unit = row.original.productId?.unit || "—";
          return <span className="text-sm">{unit}</span>;
        },
      },
      ...(showBranchCountColumn
        ? [
            {
              accessorKey: "branchCount",
              header: "Số chi nhánh",
              cell: ({ row }: { row: { original: IBranchProduct } }) => {
                const count = row.original.branchCount || 0;
                return (
                  <Badge variant="secondary" className="gap-1">
                    <LayoutGrid className="h-3 w-3" />
                    {count} chi nhánh
                  </Badge>
                );
              },
            } as ColumnDef<IBranchProduct>,
          ]
        : []),
      {
        accessorKey: "stock",
        header: showBranchCountColumn ? "Tổng tồn kho" : "Tồn kho",
        cell: ({ row }) => {
          const stock = row.getValue("stock") as number;

          if (showBranchCountColumn) {
            const minStockThreshold = row.original.minStock ?? 10;
            const isOutOfStock = stock <= 0;
            const isLow = !isOutOfStock && stock <= minStockThreshold;
            return (
              <div className="flex items-center gap-2">
                <span
                  className={
                    isOutOfStock || isLow ? "text-destructive font-medium" : ""
                  }
                >
                  {stock}
                </span>
                {isOutOfStock && (
                  <Badge variant="destructive" className="text-xs gap-1">
                    <AlertTriangle className="h-3 w-3" />
                    Hết hàng
                  </Badge>
                )}
                {isLow && (
                  <Badge
                    variant="secondary"
                    className="text-xs gap-1 bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400"
                  >
                    <AlertTriangle className="h-3 w-3" />
                    Sắp hết
                  </Badge>
                )}
              </div>
            );
          }

          const minStock = row.original.minStock;
          const isOutOfStock = stock <= 0;
          const isLow = !isOutOfStock && stock <= minStock;
          return (
            <div className="flex items-center gap-2">
              <span
                className={
                  isOutOfStock || isLow ? "text-destructive font-medium" : ""
                }
              >
                {stock}
              </span>
              {isOutOfStock && (
                <Badge variant="destructive" className="text-xs gap-1">
                  <AlertTriangle className="h-3 w-3" />
                  Hết hàng
                </Badge>
              )}
              {isLow && (
                <Badge
                  variant="secondary"
                  className="text-xs gap-1 bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400"
                >
                  <AlertTriangle className="h-3 w-3" />
                  Sắp hết
                </Badge>
              )}
            </div>
          );
        },
      },
      ...(!showBranchCountColumn
        ? [
            {
              accessorKey: "minStock",
              header: "Định mức tối thiểu",
            } as ColumnDef<IBranchProduct>,
          ]
        : []),
      ...(!showBranchCountColumn
        ? [
            {
              accessorKey: "salePrice",
              header: "Giá bán",
              cell: ({ row }: { row: { original: IBranchProduct } }) => {
                const salePrice = row.original.salePrice;
                return (
                  <div className="flex flex-wrap items-center gap-2">
                   {salePrice == null || salePrice <= 0 ? (
                    <Badge
                      variant="secondary"
                      className="text-xs bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300"
                    >
                      Chưa đặt giá
                    </Badge>
                   ) : <span className="font-medium text-primary">{formatCurrency(salePrice)}</span>}
                   {isManager && <Button
                     size="sm"
                     variant="outline"
                     onClick={() => {
                       setPricingItem(row.original);
                       setIsPriceDialogOpen(true);
                     }}
                   >
                     <Tag className="size-4" />
                     {salePrice != null && salePrice > 0 ? "Đổi giá" : "Đặt giá"}
                   </Button>}
                  </div>
                );
              },
            } as ColumnDef<IBranchProduct>,
            ...([
                  {
                    accessorKey: "avgCost",
                    header: "Giá vốn BQ",
                    cell: ({ row }: { row: { original: IBranchProduct } }) => {
                      const avgCost = row.original.avgCost;
                      return (
                        <span className="text-sm text-muted-foreground">
                          {avgCost != null ? formatCurrency(Math.round(avgCost)) : "—"}
                        </span>
                      );
                    },
                  } as ColumnDef<IBranchProduct>,
                  {
                    accessorKey: "lastImportPrice",
                    header: "Giá nhập gần nhất",
                    cell: ({ row }: { row: { original: IBranchProduct } }) => {
                      const lastImportPrice = row.original.lastImportPrice;
                      return (
                        <span className="text-sm text-muted-foreground">
                          {lastImportPrice ? formatCurrency(lastImportPrice) : "—"}
                        </span>
                      );
                    },
                  } as ColumnDef<IBranchProduct>,
                ]),
          ]
        : []),
      ...(!showBranchCountColumn
        ? [
            {
              accessorKey: "note",
              header: "Ghi chú",
              cell: ({ row }: { row: { original: IBranchProduct } }) => {
                const note = row.original.note;
                return (
                  <span className="text-sm max-w-[200px] truncate block">
                    {note || <span className="text-muted-foreground">—</span>}
                  </span>
                );
              },
            } as ColumnDef<IBranchProduct>,
          ]
        : []),
      {
        accessorKey: "updatedAt",
        header: "Cập nhật",
        cell: ({ row }) => {
          try {
            return format(
              new Date(row.getValue("updatedAt")),
              "dd/MM/yyyy HH:mm",
            );
          } catch {
            return "—";
          }
        },
      },
      {
        id: "actions",
        cell: ({ row, table }) => {
          const isAnyRowSelected =
            table.getFilteredSelectedRowModel().rows.length > 0;
          const isAggregated = row.original.isAggregated;

          return (
            <div className="flex items-center gap-1">
              <RowActions
                onView={() => handleView(row.original)}
                disabled={isAnyRowSelected}
              />
              {isManager && !isAggregated && row.original.hasStockRecord !== false && (
                <>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-primary"
                    title="Kiểm kho / Điều chỉnh tồn"
                    disabled={isAnyRowSelected}
                    onClick={() => {
                      setAdjustingItem(row.original);
                      setIsAdjustOpen(true);
                    }}
                  >
                    <ClipboardCheck className="h-4 w-4" />
                  </Button>
                </>
              )}
            </div>
          );
        },
      },
    ],
    [showBranchCountColumn, isManager],
  );

  const toolbarActions = React.useMemo(
    () => (
      <>
        {isAdmin && (
          <Select value={filterBranchId} onValueChange={setFilterBranchId}>
            <SelectTrigger className="w-full sm:w-[180px]">
              <SelectValue placeholder="Chọn chi nhánh" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả chi nhánh</SelectItem>
              {branches.map((branch) => (
                <SelectItem key={branch._id} value={branch._id}>
                  {branch.branchName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Select value={filterLowStock} onValueChange={setFilterLowStock}>
          <SelectTrigger className="w-full sm:w-[180px]">
            <SelectValue placeholder="Trạng thái tồn kho" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tất cả trạng thái</SelectItem>
            <SelectItem value="low">Sắp hết hàng</SelectItem>
          </SelectContent>
        </Select>
      </>
    ),
    [isAdmin, filterBranchId, filterLowStock, branches],
  );

  return (
    <div className="flex flex-1 flex-col gap-4 p-2 sm:p-4 pt-0">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-primary">
          Tồn kho chi nhánh
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={showStats ? "secondary" : "outline"}
            size="sm"
            onClick={() => setShowStats(!showStats)}
            className="flex-shrink-0"
          >
            <ChartBar className="mr-2 h-4 w-4" />
            <span className="hidden sm:inline">{showStats ? "Ẩn thống kê" : "Hiện thống kê"}</span>
            <span className="sm:hidden">{showStats ? "Ẩn" : "Hiện"}</span>
          </Button>
          {(
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportExcel}
              disabled={isExporting}
              className="flex-shrink-0"
            >
              {isExporting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Download className="mr-2 h-4 w-4" />
              )}
              <span className="hidden sm:inline">Xuất Excel</span>
              <span className="sm:hidden">Xuất</span>
            </Button>
          )}
        </div>
      </div>

      <Tabs defaultValue="inventory" className="flex flex-1 flex-col gap-4">
        {(
          <TabsList className="w-fit flex-wrap h-auto">
            <TabsTrigger value="inventory" className="gap-2">
              <Package className="h-4 w-4" />
              Danh sách tồn kho
            </TabsTrigger>
            <TabsTrigger value="movements" className="gap-2">
              <BookOpen className="h-4 w-4" />
              Sổ kho
            </TabsTrigger>
            <TabsTrigger value="price-history" className="gap-2">
              <BadgeDollarSign className="h-4 w-4" />
              Lịch sử giá
            </TabsTrigger>
            <TabsTrigger value="adjustments" className="gap-2">
              <History className="h-4 w-4" />
              Lịch sử kiểm kho
            </TabsTrigger>
          </TabsList>
        )}

        <TabsContent value="inventory" className="flex flex-1 flex-col gap-4 mt-0">
          {/* Stats Cards */}
          {showStats && (
            <div className={cn(
              "grid grid-cols-2 lg:grid-cols-3",
              isMobile ? "gap-2" : "gap-3 sm:gap-4"
            )}>
              <StatsCard
                title="Tổng mặt hàng"
                value={stats.totalItems}
                icon={Package}
                description="Số lượng mặt hàng đang quản lý"
                compact={isMobile}
              />
              <StatsCard
                title="Tổng số lượng"
                value={stats.totalQuantity}
                icon={Boxes}
                description="Tổng số lượng sản phẩm tất cả các loại"
                compact={isMobile}
              />
              <StatsCard
                title="Sắp hết hàng"
                value={stats.lowStockCount}
                icon={AlertTriangle}
                description="Sản phẩm dưới định mức tối thiểu"
                trend={stats.lowStockCount > 0 ? "critical" : "neutral"}
                compact={isMobile}
              />
            </div>
          )}

          <CommonTable
            columns={columns}
            data={data}
            filterCol="productId"
            filterPlaceholder="Tìm theo tên hoặc mã vạch (ID)..."
            serverPagination={pagination}
            onPageChange={(page) => setPagination((prev) => ({ ...prev, page }))}
            onSearch={setSearchTerm}
            searchValue={searchTerm}
            toolbarActions={toolbarActions}
            columnVisibility={columnVisibility}
            onColumnVisibilityChange={setColumnVisibility}
            isLoading={loading}
            getRowClassName={(row) => {
              // Aggregated view: use Product.status (global status)
              // Branch view: use BranchProduct.status (branch-specific status)
              const status = row.isAggregated ? row.productId?.status : row.status;
              return status === "inactive" ? "opacity-50" : "";
            }}
          />
        </TabsContent>

        <TabsContent value="movements" className="mt-0">
          <StockMovementsTab
            branchId={isAdmin ? (filterBranchId === "all" ? undefined : filterBranchId) : user?.branchId}
            isAdmin={isAdmin}
            refreshKey={adjustmentRefreshKey}
          />
        </TabsContent>

        <TabsContent value="price-history" className="mt-0">
          <PriceHistoryTab
            branchId={isAdmin ? (filterBranchId === "all" ? undefined : filterBranchId) : user?.branchId}
            isAdmin={isAdmin}
            refreshKey={adjustmentRefreshKey}
          />
        </TabsContent>

        <TabsContent value="adjustments" className="mt-0">
          <StockAdjustmentsTab
            branchId={isAdmin ? (filterBranchId === "all" ? undefined : filterBranchId) : user?.branchId}
            isAdmin={isAdmin}
            refreshKey={adjustmentRefreshKey}
          />
        </TabsContent>
      </Tabs>

      <SalePriceDialog
        open={isPriceDialogOpen}
        onOpenChange={setIsPriceDialogOpen}
        item={pricingItem}
        branchId={isAdmin ? (filterBranchId === "all" ? undefined : filterBranchId) : user?.branchId}
        onSuccess={() => {
          setAdjustmentRefreshKey((k) => k + 1);
          fetchData();
        }}
      />

      <StockAdjustmentDialog
        open={isAdjustOpen}
        onOpenChange={setIsAdjustOpen}
        item={adjustingItem}
        branchId={isAdmin ? (filterBranchId === "all" ? undefined : filterBranchId) : user?.branchId}
        onSuccess={() => {
          setAdjustmentRefreshKey((k) => k + 1);
          fetchData();
        }}
      />

      <ProductDetailModal
        open={isDetailOpen}
        onOpenChange={setIsDetailOpen}
        product={selectedItem}
      />

    </div>
  );
}
