"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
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
import { Checkbox } from "@/components/ui/checkbox";
import { RowActions } from "@/components/common/row-actions";
import { ConfirmDeleteDialog } from "@/components/common/confirm-delete-dialog";
import { ProductDetailModal } from "@/components/product";
import {
  ProductFormModal,
  InventoryProductFormData,
} from "@/components/forms/product-form-modal";
import { format } from "date-fns";
import stockService from "@/service/stock.service";
import branchService, { Branch } from "@/service/branch.service";
import categoryService, { Category } from "@/service/category.service";
import productService, {
  CreateProductRequest,
  UpdateProductRequest,
  Product,
} from "@/service/product.service";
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
  AlertTriangle,
  LayoutGrid,
  Boxes,
  FileSpreadsheet,
  ChartBar,
  Plus,
  Upload,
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
import Barcode from "react-barcode";
import { eventBus, Events } from "@/lib/data-events";
import { useIsMobile } from "@/hooks/useIsMobile";
import { cn } from "@/lib/utils";

export default function Page() {
  const router = useRouter();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const isManager = user?.role === "manager";
  const isStaff = user?.role === "staff";
  const canEditProduct = isAdmin;
  const isMobile = useIsMobile();

  // Data state
  const [data, setData] = React.useState<IBranchProduct[]>([]);
  const [branches, setBranches] = React.useState<Branch[]>([]);
  const [categories, setCategories] = React.useState<Category[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [stats, setStats] = React.useState<BranchProductStats>({
    totalItems: 0,
    totalQuantity: 0,
    lowStockCount: 0,
  });

  // Filter state
  const [filterBranchId, setFilterBranchId] = React.useState<string>("");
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
  const [selectedItems, setSelectedItems] = React.useState<IBranchProduct[]>(
    [],
  );
  const [isDetailOpen, setIsDetailOpen] = React.useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = React.useState(false);
  const [isProductFormOpen, setIsProductFormOpen] = React.useState(false);
  const [adjustingItem, setAdjustingItem] = React.useState<IBranchProduct | null>(null);
  const [isAdjustOpen, setIsAdjustOpen] = React.useState(false);
  const [pricingItem, setPricingItem] = React.useState<IBranchProduct | null>(null);
  const [isPriceDialogOpen, setIsPriceDialogOpen] = React.useState(false);
  const [adjustmentRefreshKey, setAdjustmentRefreshKey] = React.useState(0);
  const [editingProduct, setEditingProduct] = React.useState<Product | null>(
    null,
  );
  const [editingBranchProductId, setEditingBranchProductId] = React.useState<
    string | null
  >(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Excel export state
  const [isExporting, setIsExporting] = React.useState(false);

  // Column visibility state
  const [columnVisibility, setColumnVisibility] =
    React.useState<VisibilityState>({
      "productId.categoryId": false,
      "productId.unit": false,
      minStock: false,
      lastImportPrice: false,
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

    try {
      setLoading(true);

      const effectiveBranchId = isAdmin
        ? filterBranchId || undefined
        : user.branchId;

      if (isAdmin && !effectiveBranchId) {
        setLoading(false);
        return;
      }

      const params = {
        search: debouncedSearch || undefined,
        page: pagination.page,
        limit: pagination.limit,
        lowStockOnly: filterLowStock === "low",
      };

      const stockPromise = effectiveBranchId
        ? stockService.getByBranch(effectiveBranchId, params)
        : stockService.getAll(params);

      const [res, statsRes] = await Promise.all([
        stockPromise,
        stockService.getStats(effectiveBranchId),
      ]);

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
      console.error(error);
      toast.error("Không thể tải dữ liệu tồn kho");
    } finally {
      setLoading(false);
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

  // Fetch branches and categories
  React.useEffect(() => {
    const fetchInitialData = async () => {
      try {
        const [categoriesRes, branchesRes] = await Promise.all([
          categoryService.getAll(),
          isAdmin ? branchService.getAll() : Promise.resolve({ data: [] }),
        ]);
        if (categoriesRes.data) setCategories(categoriesRes.data);
        if (branchesRes.data) {
          const branchList = branchesRes.data;
          setBranches(branchList);
          if (isAdmin && branchList.length > 0) {
            setFilterBranchId((prev) => prev || branchList[0]._id);
          }
        }
      } catch (error) {
        console.error("Failed to fetch initial data", error);
      }
    };
    fetchInitialData();
  }, [isAdmin]);

  React.useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Handlers
  const handleView = (item: IBranchProduct) => {
    setSelectedItem(item);
    setIsDetailOpen(true);
  };

  const handleCreateProduct = () => {
    setEditingProduct(null);
    setEditingBranchProductId(null);
    setIsProductFormOpen(true);
  };

  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      let blob: Blob;
      const timestamp = format(new Date(), "yyyyMMdd-HHmm");
      let filename = `danh-sach-san-pham-${timestamp}.xlsx`;

      const effectiveBranchId = isAdmin
        ? filterBranchId || undefined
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
        blob = await exportService.exportProducts({
          search: debouncedSearch || undefined,
        });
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

  const handleEditProduct = (item: IBranchProduct) => {
    const isAggregated = item.isAggregated;

    // Extract branchId safely from populated or string format
    const extractedBranchId = item.branchId
      ? typeof item.branchId === "string"
        ? item.branchId
        : item.branchId._id
      : "";

    const productData = {
      ...item.productId,
      currentSalePrice: isAggregated
        ? item.productId.currentSalePrice
        : item.salePrice,
      lastImportPrice: isAggregated ? 0 : item.lastImportPrice || 0,
      stock: isAggregated ? 0 : (item.stock ?? 0),
      branchId: isAggregated ? "" : extractedBranchId,
      note: item.note || "",
      desc: item.note || item.productId?.desc || "",
      // CRITICAL: Status logic
      // - Aggregated mode: use Product.status (global status) - CANNOT EDIT
      // - Branch mode: use BranchProduct.status (branch-specific status) - CAN EDIT
      status: isAggregated
        ? item.productId.status || "active"
        : item.status || "active",
    };

    setEditingProduct(productData as Product);
    setEditingBranchProductId(isAggregated ? null : item._id);
    // Store branchId for later use in update
    if (!isAggregated && extractedBranchId) {
      (productData as any)._editingBranchId = extractedBranchId;
    }
    setIsProductFormOpen(true);
  };

  const handleProductFormSubmit = async (
    formData:
      | CreateProductRequest
      | UpdateProductRequest
      | InventoryProductFormData,
  ) => {
    try {
      setIsSubmitting(true);

      if (editingProduct) {
        // EDIT MODE: Cập nhật thông tin sản phẩm dùng chung
        const productUpdateData: UpdateProductRequest = {
          name: formData.name,
          categoryId: formData.categoryId,
          unit: formData.unit,
          barcode: formData.barcode,
          desc: formData.desc,
          images: formData.images,
          status: editingBranchProductId ? undefined : formData.status,
        };

        // Remove undefined fields
        Object.keys(productUpdateData).forEach((key) => {
          const typedKey = key as keyof UpdateProductRequest;
          if (productUpdateData[typedKey] === undefined) {
            delete productUpdateData[typedKey];
          }
        });

        await productService.update(editingProduct._id, productUpdateData);

        if (editingBranchProductId) {
          // Cập nhật cấu hình chi nhánh (giá bán, ghi chú, tồn kho, trạng thái bán tại chi nhánh)
          const invData = formData as InventoryProductFormData;
          const noteVal =
            invData.note !== undefined ? invData.note : invData.desc;
          const updateData: any = {
            note: noteVal,
          };

          if (invData.currentSalePrice !== undefined && invData.currentSalePrice !== null) {
            updateData.salePrice = Number(invData.currentSalePrice);
          }
          if (invData.importPrice !== undefined && invData.importPrice !== null) {
            updateData.lastImportPrice = Number(invData.importPrice);
          }
          if (invData.quantity !== undefined && invData.quantity !== null) {
            updateData.stock = Number(invData.quantity);
          }

          const branchIdForUpdate =
            isAdmin && (editingProduct as any)._editingBranchId
              ? (editingProduct as any)._editingBranchId
              : filterBranchId || undefined;

          if (branchIdForUpdate) {
            updateData.branchId = branchIdForUpdate;
          }

          await stockService.update(editingBranchProductId, updateData);

          if (formData.status) {
            await stockService.updateStatus(
              editingBranchProductId,
              formData.status,
              branchIdForUpdate,
            );
          }

          toast.success("Cập nhật sản phẩm & giá bán chi nhánh thành công!");
        } else {
          toast.success("Cập nhật thông tin sản phẩm thành công!");
        }
      } else {
        // CREATE MODE: Admin tạo sản phẩm dùng chung -> tự đồng bộ tồn kho 0 & chưa đặt giá tới mọi chi nhánh
        const createData = formData as CreateProductRequest;
        await productService.create({
          name: createData.name,
          barcode: createData.barcode,
          categoryId: createData.categoryId,
          unit: createData.unit,
          currentSalePrice: 0,
          status: createData.status || "active",
          desc: createData.desc || "",
          images: createData.images,
        });
        toast.success("Đã thêm sản phẩm mới (đồng bộ về tất cả chi nhánh với tồn kho 0)");
      }

      setIsProductFormOpen(false);
      setAdjustmentRefreshKey((k) => k + 1);
      fetchData();
      eventBus.emit(Events.DATA_CHANGED);
    } catch (error: unknown) {
      console.error("Form submit error:", error);
      toast.error(error instanceof Error ? error.message : "Có lỗi xảy ra");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteMany = (items: IBranchProduct[]) => {
    const itemsWithStock = items.filter((item) => (item.stock ?? 0) > 0);
    if (itemsWithStock.length > 0) {
      toast.error(
        `Không thể xóa ${itemsWithStock.length} sản phẩm đang còn tồn kho (> 0). Vui lòng điều chỉnh tồn kho về 0 trước khi xóa.`
      );
      return;
    }
    setSelectedItems(items);
    setIsDeleteOpen(true);
  };

  const confirmDelete = async () => {
    try {
      setIsSubmitting(true);
      await Promise.all(
        selectedItems.map((item) => stockService.delete(item._id)),
      );
      toast.success(`Đã xóa ${selectedItems.length} sản phẩm khỏi kho`);
      setSelectedItems([]);
      setIsDeleteOpen(false);
      fetchData();
      eventBus.emit(Events.DATA_CHANGED);
    } catch (error: any) {
      toast.error(error?.message || "Không thể xóa sản phẩm khỏi kho");
      setIsDeleteOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const showBranchCountColumn = false;

  const columns = React.useMemo<ColumnDef<IBranchProduct>[]>(
    () => [
      {
        id: "select",
        header: ({ table }) => (
          <Checkbox
            checked={
              table.getIsAllPageRowsSelected() ||
              (table.getIsSomePageRowsSelected() && "indeterminate")
            }
            onCheckedChange={(value) =>
              table.toggleAllPageRowsSelected(!!value)
            }
            aria-label="Select all"
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            checked={row.getIsSelected()}
            onCheckedChange={(value) => row.toggleSelected(!!value)}
            aria-label="Select row"
          />
        ),
        enableSorting: false,
        enableHiding: false,
        size: 40,
      },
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
          if (!barcode) {
            return <span className="text-xs text-muted-foreground">---</span>;
          }
          return (
            <div className="flex items-center">
              <Barcode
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
                if (salePrice == null) {
                  return (
                    <Badge
                      variant="secondary"
                      className="text-xs bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300"
                    >
                      Chưa đặt giá
                    </Badge>
                  );
                }
                return (
                  <span className="font-medium text-primary">
                    {formatCurrency(salePrice)}
                  </span>
                );
              },
            } as ColumnDef<IBranchProduct>,
            ...(!isStaff
              ? [
                  {
                    accessorKey: "avgCost",
                    header: "Giá vốn BQ",
                    cell: ({ row }: { row: { original: IBranchProduct } }) => {
                      const avgCost = row.original.avgCost || row.original.lastImportPrice;
                      return (
                        <span className="text-sm text-muted-foreground">
                          {avgCost ? formatCurrency(Math.round(avgCost)) : "—"}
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
                ]
              : []),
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
                onEdit={
                  canEditProduct
                    ? () => handleEditProduct(row.original)
                    : undefined
                }
                editLabel="Chỉnh sửa"
                disabled={isAnyRowSelected}
              />
              {(isAdmin || isManager) && !isAggregated && (
                <>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-primary"
                    title="Đặt / Đổi giá bán"
                    disabled={isAnyRowSelected}
                    onClick={() => {
                      setPricingItem(row.original);
                      setIsPriceDialogOpen(true);
                    }}
                  >
                    <Tag className="h-4 w-4" />
                  </Button>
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
    [showBranchCountColumn, canEditProduct, isAdmin, isManager, isStaff],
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
          Quản lý sản phẩm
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
          {!isStaff && (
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
          {canEditProduct && (
            <Button 
              size="sm"
              onClick={handleCreateProduct}
              className="flex-shrink-0"
            >
              <Plus className="mr-2 h-4 w-4" />
              <span className="hidden sm:inline">Thêm sản phẩm</span>
              <span className="sm:hidden">Thêm</span>
            </Button>
          )}
        </div>
      </div>

      <Tabs defaultValue="inventory" className="flex flex-1 flex-col gap-4">
        {!isStaff && (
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
            onBulkAction={isAdmin ? handleDeleteMany : undefined}
            bulkActionLabel="Xóa đã chọn"
            bulkActionIcon="trash"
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
            branchId={isAdmin ? filterBranchId : user?.branchId}
            isAdmin={isAdmin}
            refreshKey={adjustmentRefreshKey}
          />
        </TabsContent>

        <TabsContent value="price-history" className="mt-0">
          <PriceHistoryTab
            branchId={isAdmin ? filterBranchId : user?.branchId}
            isAdmin={isAdmin}
            refreshKey={adjustmentRefreshKey}
          />
        </TabsContent>

        <TabsContent value="adjustments" className="mt-0">
          <StockAdjustmentsTab
            branchId={isAdmin ? filterBranchId : user?.branchId}
            isAdmin={isAdmin}
            refreshKey={adjustmentRefreshKey}
          />
        </TabsContent>
      </Tabs>

      <SalePriceDialog
        open={isPriceDialogOpen}
        onOpenChange={setIsPriceDialogOpen}
        item={pricingItem}
        branchId={isAdmin ? filterBranchId : user?.branchId}
        onSuccess={() => {
          setAdjustmentRefreshKey((k) => k + 1);
          fetchData();
        }}
      />

      <StockAdjustmentDialog
        open={isAdjustOpen}
        onOpenChange={setIsAdjustOpen}
        item={adjustingItem}
        branchId={isAdmin ? filterBranchId : user?.branchId}
        onSuccess={() => {
          setAdjustmentRefreshKey((k) => k + 1);
          fetchData();
        }}
      />

      <ConfirmDeleteDialog
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        onConfirm={confirmDelete}
        isSubmitting={isSubmitting}
        title={`Xóa ${selectedItems.length} mục tồn kho?`}
        description="Hành động này sẽ xóa dữ liệu tồn kho của các sản phẩm đã chọn khỏi chi nhánh."
      />

      <ProductDetailModal
        open={isDetailOpen}
        onOpenChange={setIsDetailOpen}
        product={selectedItem}
      />

      {/* Product Form Modal - Thêm sản phẩm mới */}
      <ProductFormModal
        open={isProductFormOpen}
        onOpenChange={setIsProductFormOpen}
        product={editingProduct}
        categories={categories}
        onSubmit={handleProductFormSubmit}
        isSubmitting={isSubmitting}
        isInventoryMode={!!editingBranchProductId}
        branches={branches}
        isAdmin={isAdmin}
        defaultBranchId={isAdmin ? filterBranchId : user?.branchId}
        isAggregatedEdit={!!editingProduct && !editingBranchProductId}
      />
    </div>
  );
}
