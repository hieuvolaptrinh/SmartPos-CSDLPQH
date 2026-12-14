"use client";

import * as React from "react";
import { CommonTable } from "@/components/common/common-table";
import { Category } from "@/types/category";
import { ColumnDef } from "@tanstack/react-table";
import { Checkbox } from "@/components/ui/checkbox";
import { RowActions } from "@/components/common/row-actions";
import { ConfirmDeleteDialog } from "@/components/common/confirm-delete-dialog";
import { DetailModal } from "@/components/common/detail-modal";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { format } from "date-fns";
import { useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { categoryService, productService, branchService } from "@/service";
import type { Branch } from "@/service";
import { useAuth } from "@/hooks/useAuth";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatsCard } from "@/components/common/stats-card";
import { LayoutGrid, Layers, FolderOpen, Package, EyeOff, Eye } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useTableData } from "@/hooks/useTableData";
import { useStats } from "@/hooks/useStats";

export default function Page() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const canManageCategory = isAdmin;
  const [branches, setBranches] = useState<Branch[]>([]);
  const [filterBranchId, setFilterBranchId] = useState<string>("");

  React.useEffect(() => {
    if (isAdmin) {
      branchService.getAll().then((data) => {
        const branchList = data.data || [];
        setBranches(branchList);
        if (branchList.length > 0 && !filterBranchId) {
          setFilterBranchId(branchList[0]._id);
        }
      }).catch(console.error);
    }
  }, [isAdmin]);

  const effectiveBranchId = isAdmin
    ? (filterBranchId || undefined)
    : user?.branchId;

  // Use custom hooks
  const { data, loading, searchTerm, pagination, handlePageChange, handleSearch, refetch } = 
    useTableData<Category>({
      fetchFn: (params) => categoryService.getAll({ ...params, branchId: effectiveBranchId }),
      dependencies: [effectiveBranchId],
    });

  const { stats, refetch: refetchStats } = useStats<{ total: number }>({
    fetchFn: () => categoryService.getStats(effectiveBranchId),
    dependencies: [effectiveBranchId],
  });

  const { stats: categoryProductStats, refetch: refetchCatProductStats } = useStats<
    Array<{ categoryId: string; categoryName: string; count: number }>
  >({
    fetchFn: () => productService.getCategoryStats(effectiveBranchId),
    dependencies: [effectiveBranchId],
  });
  
  const [selectedItem, setSelectedItem] = useState<Category | null>(null)
  const [selectedItems, setSelectedItems] = useState<Category[]>([])
  const [isDetailOpen, setIsDetailOpen] = useState(false)
  const [isEdit, setIsEdit] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  
  const [formData, setFormData] = useState<{ name: string; desc: string }>({ name: "", desc: "" })

  const handleCreate = () => {
    setSelectedItem(null);
    setFormData({ name: "", desc: "" });
    setIsEdit(true);
    setIsDetailOpen(true);
  };

  const handleView = (item: Category) => {
    setSelectedItem(item)
    setFormData({ name: item.name, desc: item.desc || item.description || "" })
    setIsEdit(false)
    setIsDetailOpen(true)
  }

  const handleEdit = (item: Category) => {
    setSelectedItem(item)
    setFormData({ name: item.name, desc: item.desc || item.description || "" })
    setIsEdit(true)
    setIsDetailOpen(true)
  }

  const handleDelete = (item: Category) => {
    setSelectedItem(item);
    setIsDeleteOpen(true);
  };

  const handleDeleteMany = (items: Category[]) => {
    setSelectedItems(items);
    setSelectedItem(null);
    setIsDeleteOpen(true);
  };

  const handleToggleStatus = async (item: Category) => {
    try {
      const nextStatus = (item as any).status === "hidden" ? "active" : "hidden";
      await categoryService.updateStatus(item._id, nextStatus);
      toast.success(nextStatus === "hidden" ? "Đã ẩn danh mục" : "Đã hiện lại danh mục");
      refetch();
      refetchStats();
    } catch (error: any) {
      toast.error(error?.message || "Không thể thay đổi trạng thái danh mục");
    }
  };

  const confirmDelete = async () => {
    try {
        if (selectedItem) {
            await categoryService.remove(selectedItem._id)
            toast.success("Đã xóa danh mục thành công")
        } else if (selectedItems.length > 0) {
            await categoryService.deleteMany(selectedItems.map(item => item._id))
            toast.success(`Đã xóa ${selectedItems.length} danh mục thành công`)
            setSelectedItems([])
        }
        refetch();
        refetchStats();
        refetchCatProductStats();
    } catch (error: any) {
        toast.error(error?.message || "Xóa danh mục thất bại")
        console.error(error)
    } finally {
        setIsDeleteOpen(false)
        setSelectedItem(null)
    }
  };

  const handleSave = async () => {
    try {
      if (selectedItem) {
        await categoryService.update(selectedItem._id, {
          name: formData.name,
          desc: formData.desc,
          description: formData.desc,
        });
        toast.success("Cập nhật danh mục thành công");
      } else {
        await categoryService.create({
          name: formData.name,
          desc: formData.desc,
          description: formData.desc,
        });
        toast.success("Tạo danh mục thành công");
      }
      setIsDetailOpen(false);
      refetch();
      refetchStats();
      refetchCatProductStats();
    } catch (error: any) {
      toast.error(error?.message || "Có lỗi xảy ra");
    }
  };

  const columns = useMemo<ColumnDef<Category>[]>(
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
        accessorKey: "name",
        header: "Tên loại",
      },
      {
        accessorKey: "desc",
        header: "Mô tả",
      },
      {
        accessorKey: "status",
        header: "Trạng thái",
        cell: ({ row }) => {
          const isHidden = (row.original as any).status === "hidden";
          return (
            <Badge variant={isHidden ? "secondary" : "default"}>
              {isHidden ? "Đã ẩn" : "Đang hiện"}
            </Badge>
          );
        },
      },
      {
        accessorKey: "createdAt",
        header: "Ngày tạo",
        cell: ({ row }) => {
          try {
            return format(new Date(row.getValue("createdAt")), "dd/MM/yyyy");
          } catch {
            return row.getValue("createdAt");
          }
        },
      },
      {
        id: "actions",
        cell: ({ row, table }) => {
          const isAnyRowSelected = table.getFilteredSelectedRowModel().rows.length > 0;
          const isHidden = (row.original as any).status === "hidden";
          return (
            <div className="flex items-center gap-1">
              {isAdmin && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  title={isHidden ? "Hiện danh mục" : "Ẩn danh mục"}
                  onClick={() => handleToggleStatus(row.original)}
                  disabled={isAnyRowSelected}
                >
                  {isHidden ? <Eye className="h-4 w-4 text-emerald-600" /> : <EyeOff className="h-4 w-4 text-muted-foreground" />}
                </Button>
              )}
              <RowActions
                onView={() => handleView(row.original)}
                onEdit={canManageCategory ? () => handleEdit(row.original) : undefined}
                onDelete={isAdmin ? () => handleDelete(row.original) : undefined}
                disabled={isAnyRowSelected}
              />
            </div>
          );
        },
      },
    ],
    [canManageCategory]
  );

  const totalCategories = stats?.total ?? pagination?.total ?? data.length;
  const categoriesWithProducts = categoryProductStats?.filter((c) => c.count > 0).length || 0;
  const categoriesEmpty = Math.max(0, totalCategories - categoriesWithProducts);
  const totalProducts = categoryProductStats?.reduce((sum, c) => sum + (c.count || 0), 0) || 0;

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 pt-0">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight text-primary">Quản lý loại sản phẩm</h1>
        {canManageCategory && (
          <div className="flex gap-2">
            <Button onClick={handleCreate}>+ Thêm mới</Button>
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:gap-4 grid-cols-2 lg:grid-cols-4">
        <StatsCard
          title="Tổng danh mục"
          value={totalCategories}
          icon={LayoutGrid}
          description="Tổng số danh mục sản phẩm"
        />
        <StatsCard
          title="Có sản phẩm"
          value={categoriesWithProducts}
          icon={Layers}
          description="Danh mục đang gắn sản phẩm"
          trend={categoriesWithProducts > 0 ? "positive" : undefined}
        />
        <StatsCard
          title="Chưa có sản phẩm"
          value={categoriesEmpty}
          icon={FolderOpen}
          description="Danh mục chưa có sản phẩm"
          trend={categoriesEmpty > 0 ? "neutral" : undefined}
        />
        <StatsCard
          title="Tổng sản phẩm"
          value={totalProducts}
          icon={Package}
          description="Sản phẩm thuộc các danh mục"
        />
      </div>

      <CommonTable 
        columns={columns} 
        data={data} 
        filterCol="name" 
        filterPlaceholder="Tìm loại sản phẩm..." 
        onBulkAction={isAdmin ? handleDeleteMany : undefined}
        bulkActionLabel={isAdmin ? "Xóa đã chọn" : undefined}
        bulkActionIcon="trash"
        serverPagination={pagination}
        onPageChange={handlePageChange}
        onSearch={handleSearch}
        searchValue={searchTerm}
        toolbarActions={
          isAdmin && (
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
          )
        }
      />
      
       <ConfirmDeleteDialog 
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        onConfirm={confirmDelete}
        title={selectedItem ? `Xóa danh mục ${selectedItem?.name}?` : `Xóa ${selectedItems.length} danh mục đang chọn?`}
        description={selectedItem ? undefined : "Hành động này sẽ xóa tất cả các danh mục đã chọn. Bạn có chắc chắn muốn tiếp tục?"}
      />

      <DetailModal
        open={isDetailOpen}
        onOpenChange={setIsDetailOpen}
        title={
          isEdit
            ? selectedItem
              ? "Chỉnh sửa danh mục"
              : "Thêm mới danh mục"
            : "Chi tiết danh mục"
        }
        onEdit={!isEdit && canManageCategory ? () => setIsEdit(true) : undefined}
        footer={
          isEdit ? (
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setIsDetailOpen(false)}>
                Hủy
              </Button>
              <Button onClick={handleSave}>Lưu</Button>
            </div>
          ) : undefined
        }
      >
        <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
                <Label className="text-right">Tên loại</Label>
                <Input 
                    value={formData.name} 
                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                    className="col-span-3" 
                    readOnly={!isEdit} 
                    disabled={!isEdit}
                    placeholder="Nhập tên loại sản phẩm"
                />
            </div>
                <div className="grid grid-cols-4 items-center gap-4">
                    <Label className="text-right">Mô tả</Label>
                    <Input 
                        value={formData.desc}
                        onChange={(e) => setFormData({...formData, desc: e.target.value})}
                        className="col-span-3" 
                        readOnly={!isEdit} 
                        disabled={!isEdit}
                        placeholder="Nhập mô tả"
                    />
                </div>
        </div>
      </DetailModal>
    </div>
  );
}
