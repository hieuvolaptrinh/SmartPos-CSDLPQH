"use client";

import { ProtectedRoute } from "@/components/common/ProtectedRoute";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CommonTable } from "@/components/common/common-table";
import { ImportReceipt, ImportReceiptStats } from "@/service/import-receipt.service";
import { ColumnDef } from "@tanstack/react-table";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ReceivingDialog, ReceivingAction } from "@/components/import-receipt/receiving-dialog";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { DetailModal } from "@/components/common/detail-modal";
import { ConfirmDeleteDialog } from "@/components/common/confirm-delete-dialog";
import { toast } from "sonner";
import { Loader2, Plus, Upload, Eye, MoreHorizontal, FileText, CheckCircle, Clock, DollarSign, AlertTriangle } from "lucide-react";
import { formatCurrency } from "@/utils/format.utils";
import { formatSmartCurrency } from "@/utils/number.utils";
import { useAuth } from "@/hooks/useAuth";
import importReceiptService, { deliveryDay } from "@/service/import-receipt.service";
import branchService, { Branch } from "@/service/branch.service";
import { ImportReceiptDetailTable, BatchHistory } from "@/components/import-receipt/import-receipt-detail-table";
import { SupplierTab } from "@/components/import-receipt/supplier-tabs";
import { ReceiptSupplier } from "@/components/import-receipt/supplier-controls";
import { ImportReceiptExcelModal } from "@/components/forms/import-receipt-excel-modal";
import { StatsCard } from "@/components/common/stats-card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DateRangeFilter, DateRangeValue } from "@/components/common/date-range-filter";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useFilteredTableData } from "@/hooks/useFilteredTableData";
import { useStats } from "@/hooks/useStats";
import { ErrorReceiptsTab } from "@/components/import-receipt/error-receipts-tab";

interface DateFilters {
  branchId?: string;
  status?: string;
  period?: string;
  startDate?: string;
  endDate?: string;
}

// Helper để lấy tên từ populated field
const getBranchName = (branchId: ImportReceipt["branchId"]): string => {
  if (!branchId) return "—";
  if (typeof branchId === "object" && branchId?.branchName) {
    return branchId.branchName;
  }
  return "—"; // Chi nhánh đã bị xóa hoặc không tồn tại
};

const getCreatedByName = (createdBy: ImportReceipt["createdBy"]): string => {
  if (typeof createdBy === "object") {
    return createdBy?.name || createdBy?.userName || "---";
  }
  return String(createdBy);
};

// Status badge helper
const getStatusBadge = (status: ImportReceipt["status"]) => {
  if (status === "partially_received") return <Badge className="bg-amber-100 text-amber-900">Nhập một phần</Badge>;
  const config = {
    processing: { label: "Đang xử lý", variant: "outline" as const },
    completed: { label: "Hoàn thành", variant: "default" as const },
    pending: { label: "Chờ xử lý", variant: "secondary" as const },
    cancelled: { label: "Đã hủy", variant: "destructive" as const },
  };
  const { label, variant } = config[status] || { label: status, variant: "outline" as const };
  return <Badge variant={variant}>{label}</Badge>;
};

export default function Page() {
  return <ProtectedRoute allowedRoles={["admin", "manager"]}><ImportReceiptsPage /></ProtectedRoute>;
}

function ImportReceiptsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const isManager = user?.role === "manager";


  // Use custom hooks - Backend will auto-inject branchId for staff via middleware
  const { 
    data, 
    loading, 
    searchTerm, 
    pagination, 
    filters,
    handlePageChange, 
    handleSearch,
    updateFilter,
    refetch 
  } = useFilteredTableData<ImportReceipt, DateFilters>({
    fetchFn: importReceiptService.getAll,
    initialFilters: { branchId: undefined, status: undefined, period: undefined, startDate: undefined, endDate: undefined },
  });

  const { stats, refetch: refetchStats } = useStats<ImportReceiptStats>({
    fetchFn: () => importReceiptService.getStats(
      isAdmin ? filters.branchId : user?.branchId, 
      filters.period, 
      filters.startDate, 
      filters.endDate
    ),
    dependencies: [filters.branchId, filters.period, filters.startDate, filters.endDate, isAdmin, user?.branchId],
  });

  const [branches, setBranches] = React.useState<Branch[]>([]);
  const [selectedItem, setSelectedItem] = React.useState<ImportReceipt | null>(null);
  const [selectedItems, setSelectedItems] = React.useState<ImportReceipt[]>([]);

  const [isDetailOpen, setIsDetailOpen] = React.useState(false);
  const [action, setAction] = React.useState<ReceivingAction | null>(null);
  const refresh = () => {
    refetch();
    refetchStats();
  };
  const startAction = (item: ImportReceipt, next: ReceivingAction) => {
    setIsDetailOpen(false);
    setSelectedItem(item);
    setAction(next);
  };
  const [isConfirmOpen, setIsConfirmOpen] = React.useState(false);
  const [isCancelOpen, setIsCancelOpen] = React.useState(false);
  const [isBulkCancelOpen, setIsBulkCancelOpen] = React.useState(false);
  const [isMarkErrorOpen, setIsMarkErrorOpen] = React.useState(false);
  const [cancelReason, setCancelReason] = React.useState("");
  const [errorNote, setErrorNote] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState("normal");
  const [isImportExcelOpen, setIsImportExcelOpen] = React.useState(false);

  // Fetch branches for admin filter dropdown
  React.useEffect(() => {
    const fetchBranches = async () => {
      try {
        const res = await branchService.getAll();
        if (res.data) setBranches(res.data);
      } catch (error) {
        console.error("Failed to fetch branches:", error);
      }
    };
    fetchBranches();
  }, []);

  const handleDeleteMany = (items: ImportReceipt[]) => {
    const pendingItems = items.filter((i) => i.status === "pending");
    if (pendingItems.length === 0) {
      toast.error("Chỉ có thể hủy các phiếu đang ở trạng thái chờ xử lý");
      return;
    }
    if (pendingItems.length < items.length) {
      toast.warning("Một số phiếu không ở trạng thái chờ xử lý đã bị bỏ qua");
    }

    setSelectedItems(pendingItems);
    setSelectedItem(null);
    setCancelReason("");
    setIsBulkCancelOpen(true);
  };

  const confirmBulkCancel = async () => {
    try {
      setIsSubmitting(true);
      const promises = selectedItems.map((item) =>
        importReceiptService.cancel(item._id, cancelReason || "Hủy hàng loạt")
      );
      const results = await Promise.allSettled(promises);
      const failed = results.filter(result => result.status === "rejected");
      if (failed.length) {
        toast.error(`Có ${failed.length} phiếu đã thay đổi hoặc không thể hủy`);
      }
      if (results.length > failed.length) toast.success(`Đã hủy ${results.length - failed.length} phiếu nhập`);
      setSelectedItems([]);
      setIsBulkCancelOpen(false);
      refresh();
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handlers
  const handleView = (item: ImportReceipt) => {
    setSelectedItem(item);
    setIsDetailOpen(true);
  };

  const handleCreate = () => {
    router.push("/trang-quan-ly/nhap-hang/tao-moi");
  };

  const handleConfirm = (item: ImportReceipt) => {
    setSelectedItem(item);
    setIsConfirmOpen(true);
  };

  const handleCancel = (item: ImportReceipt) => {
    setSelectedItem(item);
    setCancelReason("");
    setIsCancelOpen(true);
  };

  const handleMarkError = (item: ImportReceipt) => {
    setSelectedItem(item);
    setErrorNote("");
    setIsMarkErrorOpen(true);
  };

  // Confirm receipt (update stock)
  const confirmReceipt = async () => {
    if (!selectedItem) return;
    try {
      setIsSubmitting(true);
      const result = await importReceiptService.confirm(selectedItem._id, selectedItem.revision);
      result.data?.priceWarnings?.forEach(message => toast.warning(message));
      toast.success("Xác nhận phiếu nhập thành công! Đã cập nhật tồn kho.");
      setIsConfirmOpen(false);
      setSelectedItem(null);
      refresh();
    } catch (error: unknown) {
      console.error("Confirm error:", error);
      const errMsg = error instanceof Error ? error.message : "Có lỗi xảy ra";
      toast.error(errMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Cancel receipt
  const cancelReceipt = async () => {
    if (!selectedItem) return;
    try {
      setIsSubmitting(true);
      await importReceiptService.cancel(selectedItem._id, cancelReason);
      toast.success("Đã hủy phiếu nhập!");
      setIsCancelOpen(false);
      setSelectedItem(null);
      refresh();
    } catch (error: unknown) {
      console.error("Cancel error:", error);
      const errMsg = error instanceof Error ? error.message : "Có lỗi xảy ra";
      toast.error(errMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Mark as error
  const markAsError = async () => {
    if (!selectedItem) return;
    
    // Validate errorNote
    if (!errorNote || errorNote.trim() === "") {
      toast.error("Vui lòng nhập lý do đánh dấu lỗi");
      return;
    }
    
    try {
      setIsSubmitting(true);
      await importReceiptService.markAsError(selectedItem._id, errorNote);
      toast.success("Đã đánh dấu phiếu lỗi.");
      setIsMarkErrorOpen(false);
      setSelectedItem(null);
      setErrorNote("");
      refresh();
    } catch (error: unknown) {
      console.error("Mark error:", error);
      const errMsg = error instanceof Error ? error.message : "Có lỗi xảy ra";
      toast.error(errMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns: ColumnDef<ImportReceipt>[] = [
      {
        id: "select",
        header: ({ table }) => (
          <Checkbox
            checked={
              table.getIsAllPageRowsSelected() ||
              (table.getIsSomePageRowsSelected() && "indeterminate")
            }
            onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
            aria-label="Chọn tất cả phiếu chờ"
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            disabled={!row.getCanSelect()}
            checked={row.getIsSelected()}
            onCheckedChange={(value) => row.toggleSelected(!!value)}
            aria-label="Chọn phiếu"
          />
        ),
        enableSorting: false,
        enableHiding: false,
      },
      {
        accessorKey: "code",
        header: "Phiếu nhập",
        cell: ({ row: { original: item } }) => (
          <div>
            <button className="font-mono font-medium text-primary hover:underline" onClick={() => handleView(item)}>{item.code}</button>
            <div className="text-xs text-muted-foreground">{format(new Date(item.createdAt), "dd/MM/yyyy HH:mm")}</div>
          </div>
        ),
      },
      {
        id: "actions",
        header: "Thao tác",
        cell: ({ row, table }) => {
          const item = row.original;
          const pending = item.status === "pending";
          const partial = item.status === "partially_received";
          const disabled = table.getFilteredSelectedRowModel().rows.length > 0;
          return (
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon" title="Xem chi tiết" onClick={() => handleView(item)}><Eye /></Button>
              {(pending || partial) && <>
                <Button size="sm" variant="outline" disabled={disabled} onClick={() => startAction(item, "receive")}>
                  {partial ? "Nhập tiếp" : "Nhập đợt"}
                </Button>
                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" disabled={disabled} aria-label="Thao tác khác"><MoreHorizontal /></Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => handleConfirm(item)}>
                      {partial ? "Xác nhận đủ phần còn lại" : "Xác nhận nhập đủ"}
                    </DropdownMenuItem>
                    {pending && !item.receivingBatches.length && <DropdownMenuItem
                      onSelect={() => router.push(`/trang-quan-ly/nhap-hang/tao-moi?edit=${item._id}`)}>Sửa phiếu</DropdownMenuItem>}
                    <DropdownMenuItem onSelect={() => startAction(item, "date")}>Đổi ngày giao</DropdownMenuItem>
                    {partial && <DropdownMenuItem onSelect={() => startAction(item, "close")}>Chốt thiếu</DropdownMenuItem>}
                    {pending && <DropdownMenuItem onSelect={() => handleMarkError(item)}>Đánh dấu lỗi</DropdownMenuItem>}
                    {pending && <DropdownMenuItem onSelect={() => handleCancel(item)}>Hủy phiếu</DropdownMenuItem>}
                  </DropdownMenuContent>
                </DropdownMenu>
              </>}
            </div>
          );
        },
      },
      {
        accessorKey: "supplierName",
        header: "Nhà cung cấp",
        cell: ({ row: { original: item } }) => (
          <div className="max-w-40 truncate" title={item.supplierName}>
            {item.supplierName || "—"}
            {isAdmin && !filters.branchId && <div className="truncate text-xs text-muted-foreground">{getBranchName(item.branchId)}</div>}
          </div>
        ),
      },
      {
        id: "progress",
        header: "Tiến độ nhập",
        cell: ({ row: { original: item } }) => {
          const ordered = item.listProduct.reduce((sum, line) => sum + line.quantity, 0);
          const received = item.listProduct.reduce((sum, line) => sum + line.receivedQuantity, 0);
          return <div className="min-w-24 text-xs">
            {received}/{ordered} {item.closedShort && <span className="text-amber-700">· Chốt thiếu</span>}
            <progress className="mt-1 block h-1.5 w-full accent-blue-600" max={ordered || 1} value={received} />
          </div>;
        },
      },
      {
        accessorKey: "receivedAmount",
        header: "Thực nhập / Đặt",
        cell: ({ row: { original: item } }) => <div className="text-right">
          <div className="font-medium">{formatCurrency(item.receivedAmount)}</div>
          <div className="text-xs text-muted-foreground">{formatCurrency(item.totalAmount)}</div>
        </div>,
      },
      {
        accessorKey: "expectedDeliveryDate",
        header: "Dự kiến giao",
        cell: ({ row: { original: item } }) => <div>
          {deliveryDay(item.expectedDeliveryDate).split("-").reverse().join("/") || "—"}
          {item.isOverdue && <div className="text-xs font-medium text-destructive">Quá hạn {item.overdueDays} ngày</div>}
        </div>,
      },
      {
        accessorKey: "status",
        header: "Trạng thái",
        cell: ({ row }) => getStatusBadge(row.original.status),
      },

    ];

  // Handle date range filter change
  const handleDateRangeChange = (value: DateRangeValue) => {
    updateFilter("period", value.period);
    updateFilter("startDate", value.startDate);
    updateFilter("endDate", value.endDate);
  };

  const toolbarActions = (
    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto flex-wrap">
      {isAdmin && (
        <Select 
          value={filters.branchId || "all"} 
          onValueChange={(value) => updateFilter("branchId", value === "all" ? undefined : value)}
        >
          <SelectTrigger className="w-full sm:w-[180px]">
            <SelectValue placeholder="Tất cả chi nhánh" />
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
      <Select 
        value={filters.status || "all"} 
        onValueChange={(value) => updateFilter("status", value === "all" ? undefined : value)}
      >
        <SelectTrigger className="w-full sm:w-[180px]">
          <SelectValue placeholder="Trạng thái" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Tất cả trạng thái</SelectItem>
          <SelectItem value="pending">Chờ xử lý</SelectItem>
          <SelectItem value="partially_received">Nhập một phần</SelectItem>
          <SelectItem value="overdue">Quá hạn giao</SelectItem>
          <SelectItem value="completed">Hoàn thành</SelectItem>
          <SelectItem value="cancelled">Đã hủy</SelectItem>
        </SelectContent>
      </Select>
      <DateRangeFilter
        value={{
          period: filters.period,
          startDate: filters.startDate,
          endDate: filters.endDate,
        }}
        onChange={handleDateRangeChange}
        className="w-full sm:w-[160px]"
      />
    </div>
  );

  return (
    <div className="flex flex-1 flex-col gap-4 p-2 sm:p-4 pt-0">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-primary">Quản lý nhập hàng</h1>
        {(isManager || isAdmin) && (
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Button
              variant="outline"
              onClick={() => setIsImportExcelOpen(true)}
              className="flex-1 sm:flex-none"
            >
              <Upload className="mr-2 h-4 w-4" />
              <span className="hidden sm:inline">Nhập Excel</span>
              <span className="sm:hidden">Nhập</span>
            </Button>
            <Button onClick={handleCreate} className="flex-1 sm:flex-none">
              <Plus className="mr-2 h-4 w-4" />
              <span className="hidden sm:inline">Tạo phiếu nhập</span>
              <span className="sm:hidden">Tạo phiếu</span>
            </Button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col">
        <TabsList className="grid h-auto w-full max-w-3xl grid-cols-2 sm:grid-cols-4">
          <TabsTrigger value="normal" className="text-xs sm:text-sm">
            <FileText className="mr-1 sm:mr-2 h-3 w-3 sm:h-4 sm:w-4" />
            <span className="hidden sm:inline">Phiếu nhập</span>
            <span className="sm:hidden">Nhập</span>
          </TabsTrigger>
          <TabsTrigger value="error" className="text-xs sm:text-sm">
            <AlertTriangle className="mr-1 sm:mr-2 h-3 w-3 sm:h-4 sm:w-4" />
            <span className="hidden sm:inline">Phiếu lỗi</span>
            <span className="sm:hidden">Lỗi</span>
          </TabsTrigger>
          <TabsTrigger value="suppliers" className="text-xs sm:text-sm">Nhà cung cấp</TabsTrigger>
          <TabsTrigger value="supplier-report" className="text-xs sm:text-sm">Thống kê theo NCC</TabsTrigger>
        </TabsList>
        {user && (isManager || isAdmin) && ["suppliers", "supplier-report"].map(tab => (
          <TabsContent key={tab} value={tab} className="mt-4 min-w-0">
            <SupplierTab report={tab === "supplier-report"} branches={isAdmin ? branches : undefined} ownBranch={user.branchId || ""} />
          </TabsContent>
        ))}

        <TabsContent value="normal" className="flex-1 flex flex-col gap-4 mt-4">
          {/* Stats Cards */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <StatsCard compact title="Tổng phiếu nhập" value={stats?.totalReceipts || 0} icon={FileText} />
            <StatsCard compact title="Chờ xử lý" value={stats?.pendingCount || 0} icon={Clock} />
            <StatsCard compact title="Nhập một phần" value={stats?.partiallyReceivedCount || 0} icon={Clock} />
            <button className="cursor-pointer text-left [&>*]:h-full" onClick={() => updateFilter("status", "overdue")}>
              <StatsCard compact title="Quá hạn giao" value={stats?.overdueCount || 0} icon={AlertTriangle}
                className={stats?.overdueCount ? "border-red-200 bg-red-50 dark:bg-red-950/20" : ""} />
            </button>
            <StatsCard compact title="Hoàn thành" value={stats?.completedCount || 0} icon={CheckCircle} />
            <StatsCard compact title="Tiền thực nhập" value={formatSmartCurrency(stats?.totalValue || 0)}
              rawValue={stats?.totalValue} showDetailedTooltip icon={DollarSign} />
          </div>

          {loading ? (
            <div className="flex flex-1 items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : (
            <CommonTable
              columns={columns}
              data={data}
              filterCol="code"
              filterPlaceholder="Tìm mã phiếu nhập..."
              canSelectRow={item => item.status === "pending"}
              onBulkAction={handleDeleteMany}
              getRowClassName={item => item.isOverdue ? "bg-red-50/70 dark:bg-red-950/30" : ""}
              bulkActionLabel="Hủy đã chọn"
              bulkActionIcon="trash"
              toolbarActions={toolbarActions}
              serverPagination={pagination}
              onPageChange={handlePageChange}
              onSearch={handleSearch}
              searchValue={searchTerm}
            />
          )}
        </TabsContent>

        <TabsContent value="error" className="flex-1 flex flex-col mt-4">
          <ErrorReceiptsTab
            isAdmin={isAdmin}
            isManager={isManager}
            branches={branches}
            userBranchId={user?.branchId}
          />
        </TabsContent>
      </Tabs>

      {action && selectedItem && <ReceivingDialog
        receipt={selectedItem} action={action} onClose={() => { setAction(null); setSelectedItem(null); }}
        onSaved={() => { setAction(null); setSelectedItem(null); refresh(); }}
      />}

      {/* Confirm Dialog */}
      <ConfirmDeleteDialog
        open={isConfirmOpen}
        onOpenChange={setIsConfirmOpen}
        onConfirm={confirmReceipt}
        isSubmitting={isSubmitting}
        title="Xác nhận nhập đủ phần còn lại?"
        description={`Phiếu ${selectedItem?.code} sẽ nhập thêm ${selectedItem?.listProduct.reduce((sum, item) => sum + item.remainingQuantity, 0)} sản phẩm theo giá đặt ban đầu và hoàn thành.`}
        variant="default"
        confirmLabel="Xác nhận"
      />

      {/* Cancel Dialog */}
      <ConfirmDeleteDialog
        open={isCancelOpen}
        onOpenChange={setIsCancelOpen}
        onConfirm={cancelReceipt}
        isSubmitting={isSubmitting}
        title="Hủy phiếu nhập?"
        description={
          <div className="space-y-4">
            <p>Bạn có chắc chắn muốn hủy phiếu {selectedItem?.code}?</p>
            <div className="space-y-2">
              <Label>Lý do hủy</Label>
              <Textarea
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Nhập lý do hủy phiếu..."
                rows={2}
              />
            </div>
          </div>
        }
      />

      {/* Bulk Cancel Dialog */}
      <ConfirmDeleteDialog
        open={isBulkCancelOpen}
        onOpenChange={setIsBulkCancelOpen}
        onConfirm={confirmBulkCancel}
        isSubmitting={isSubmitting}
        title={`Hủy ${selectedItems.length} phiếu nhập?`}
        description={
          <div className="space-y-4">
            <p>Bạn có chắc chắn muốn hủy các phiếu đã chọn? Hành động này không thể hoàn tác.</p>
            <div className="space-y-2">
              <Label>Lý do hủy chung</Label>
              <Textarea
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Nhập lý do hủy..."
                rows={2}
              />
            </div>
          </div>
        }
      />

      {/* Mark Error Dialog */}
      <ConfirmDeleteDialog
        open={isMarkErrorOpen}
        onOpenChange={setIsMarkErrorOpen}
        onConfirm={markAsError}
        isSubmitting={isSubmitting}
        title="Đánh dấu phiếu lỗi?"
        description={
          <div className="space-y-4">
            <p className="text-destructive font-medium">
              Đánh dấu phiếu {selectedItem?.code} là phiếu lỗi?
            </p>
            <div className="space-y-2">
              <Label>Lý do đánh dấu lỗi <span className="text-destructive">*</span></Label>
              <Textarea
                value={errorNote}
                onChange={(e) => setErrorNote(e.target.value)}
                placeholder="Ví dụ: Nhập sai số lượng, nhập sai giá, nhà cung cấp giao sai hàng..."
                rows={3}
              />
            </div>
          </div>
        }
        variant="destructive"
        confirmLabel="Đánh dấu lỗi"
      />

      {/* Detail Modal */}
      <DetailModal
        open={isDetailOpen}
        onOpenChange={setIsDetailOpen}
        title="Chi tiết phiếu nhập"
        maxWidth="4xl"
        className="grid-cols-1"
        footer={selectedItem && ["pending", "partially_received"].includes(selectedItem.status) ? (
          <div className="flex flex-wrap gap-2">
            {selectedItem.status === "pending" ?
              <Button variant="outline" onClick={() => { setIsDetailOpen(false); handleCancel(selectedItem); }}>Hủy phiếu</Button> :
              <Button variant="outline" onClick={() => startAction(selectedItem, "close")}>Chốt thiếu</Button>}
            <Button variant="outline" onClick={() => { setIsDetailOpen(false); handleConfirm(selectedItem); }}>Xác nhận nhập đủ</Button>
            <Button onClick={() => startAction(selectedItem, "receive")}>Nhập đợt</Button>
          </div>) : undefined}
      >
        {selectedItem && (
          <div className="space-y-6">
            {/* Header Info */}
            <div className="flex items-center justify-between pb-4 border-b">
              <div>
                <p className="text-sm text-muted-foreground">Mã phiếu</p>
                <p className="text-xl font-semibold">{selectedItem.code}</p>
              </div>
              <div>{getStatusBadge(selectedItem.status)}</div>
            </div>

            {!!selectedItem.priceWarnings?.length && (
              <ul className="list-disc pl-5 text-sm text-amber-700">
                {selectedItem.priceWarnings.map((warning, index) => <li key={index}>{warning}</li>)}
              </ul>
            )}
            {!!selectedItem.proposedPrices?.length && selectedItem.status === "pending" && (
              <p className="text-sm text-muted-foreground">
                Phiếu có {selectedItem.proposedPrices.length} giá bán sẽ áp dụng khi xác nhận.
              </p>
            )}
            {/* Info Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="space-y-1">
                <p className="text-sm text-muted-foreground">Chi nhánh</p>
                <p className="font-medium">{getBranchName(selectedItem.branchId)}</p>
              </div>
              <div className="space-y-1">
                <p className="text-sm text-muted-foreground">Nhà cung cấp</p>
                <p className="font-medium">{selectedItem.supplierName || "---"}</p>
              </div>
              <div className="space-y-1">
                <p className="text-sm text-muted-foreground">Người tạo</p>
                <p className="font-medium">{getCreatedByName(selectedItem.createdBy)}</p>
              </div>
              <div className="space-y-1">
                <p className="text-sm text-muted-foreground">Ngày tạo</p>
                <p className="font-medium">{format(new Date(selectedItem.createdAt), "dd/MM/yyyy HH:mm")}</p>
              </div>
            </div>

            {selectedItem.note && (
              <div className="p-3 bg-muted/50 rounded-lg">
                <p className="text-sm text-muted-foreground mb-1">Ghi chú</p>
                <p>{selectedItem.note}</p>
              </div>
            )}

            {selectedItem.expectedDeliveryDate && <p>Ngày dự kiến giao · {deliveryDay(selectedItem.expectedDeliveryDate).split("-").reverse().join("/")}</p>}
            <ReceiptSupplier key={selectedItem._id} receipt={selectedItem} onSaved={() => { setIsDetailOpen(false); refresh(); }} />
            <BatchHistory receipt={selectedItem} />
            {/* Products Table */}
            <div>
              <h4 className="mb-3 font-medium">
                Danh sách sản phẩm ({selectedItem.listProduct.length})
              </h4>
              <ImportReceiptDetailTable
                key={selectedItem._id}
                products={selectedItem.listProduct}
                totalAmount={selectedItem.totalAmount}
              />
            </div>
          </div>
        )}
      </DetailModal>

      {/* Import Excel Modal */}
      <ImportReceiptExcelModal
        branches={isAdmin ? branches : undefined}
        open={isImportExcelOpen}
        onOpenChange={setIsImportExcelOpen}
        onSuccess={refresh}
      />
    </div>
  );
}
