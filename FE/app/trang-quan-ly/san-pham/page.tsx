"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ColumnDef } from "@tanstack/react-table";
import { FileSpreadsheet, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { CommonTable } from "@/components/common/common-table";
import { ImportExcelModal } from "@/components/forms/import-excel-modal";
import { ProductFormModal } from "@/components/forms/product-form-modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useTableData } from "@/hooks/useTableData";
import categoryService, { Category } from "@/service/category.service";
import productService, { Product, UpdateProductRequest } from "@/service/product.service";

export default function ProductsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [categories, setCategories] = useState<Category[]>([]);
  const [product, setProduct] = useState<Product | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const table = useTableData<Product>({ fetchFn: productService.getAll });

  const refreshCategories = () => categoryService.getAll()
    .then(result => setCategories(result.data || []))
    .catch(() => toast.error("Không thể tải danh mục sản phẩm"));

  useEffect(() => {
    if (isAdmin) void refreshCategories();
  }, [isAdmin]);

  const columns = useMemo<ColumnDef<Product>[]>(() => [
    { accessorKey: "barcode", header: "Mã sản phẩm" },
    { accessorKey: "name", header: "Tên sản phẩm" },
    {
      id: "category",
      header: "Danh mục",
      accessorFn: row => typeof row.categoryId === "object" ? row.categoryId?.name : "",
    },
    { accessorKey: "unit", header: "Đơn vị" },
    {
      accessorKey: "status",
      header: "Trạng thái",
      cell: ({ row }) => <Badge variant={row.original.status === "active" ? "secondary" : "outline"}>
        {row.original.status === "active" ? "Đang kinh doanh" : "Ngừng kinh doanh"}
      </Badge>,
    },
    ...(isAdmin ? [{
      id: "edit",
      cell: ({ row }) => <Button variant="ghost" size="icon" aria-label={`Sửa ${row.original.name}`}
        onClick={() => { setProduct(row.original); setFormOpen(true); }}>
        <Pencil className="size-4" />
      </Button>,
    } satisfies ColumnDef<Product>] : []),
  ], [isAdmin]);

  const save = async (data: UpdateProductRequest) => {
    const { name, categoryId, unit, barcode, images, desc, status } = data;
    const fields = { name, categoryId, unit, barcode, images, desc, status };
    setSaving(true);
    try {
      if (product) await productService.update(product._id, fields);
      else if (name && categoryId && unit) await productService.create({ ...fields, name, categoryId, unit, currentSalePrice: 0 });
      setFormOpen(false);
      toast.success(product ? "Đã cập nhật sản phẩm" : "Đã tạo sản phẩm cho toàn chuỗi");
      table.refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể lưu sản phẩm");
    } finally {
      setSaving(false);
    }
  };

  return <div className="flex flex-1 flex-col gap-4 p-2 sm:p-4 pt-0">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-primary">{isAdmin ? "Quản lý sản phẩm" : "Sản phẩm"}</h1>
      {user?.role === "manager" && <Button variant="outline" asChild>
        <Link href="/trang-quan-ly/ton-kho">Đặt giá bán tại Tồn kho chi nhánh</Link>
      </Button>}
      {isAdmin && <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => setImportOpen(true)}>
          <FileSpreadsheet className="size-4" /> Nhập sản phẩm từ Excel
        </Button>
        <Button onClick={() => { setProduct(null); setFormOpen(true); }}>
          <Plus className="size-4" /> Thêm sản phẩm
        </Button>
      </div>}
    </div>
    <CommonTable
      columns={columns} data={table.data} filterCol="name"
      filterPlaceholder="Tìm tên hoặc mã sản phẩm…"
      serverPagination={table.pagination} onPageChange={table.handlePageChange}
      onSearch={table.handleSearch} searchValue={table.searchTerm} isLoading={table.loading}
    />
    {isAdmin && <>
      <ProductFormModal open={formOpen} onOpenChange={setFormOpen} product={product}
        categories={categories} onSubmit={save} isSubmitting={saving} isAdmin isAggregatedEdit />
      <ImportExcelModal open={importOpen} onOpenChange={setImportOpen} onSuccess={() => {
        table.refetch();
        void refreshCategories();
      }} />
    </>}
  </div>;
}
