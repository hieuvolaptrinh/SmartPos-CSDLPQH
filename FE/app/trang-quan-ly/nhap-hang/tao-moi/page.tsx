"use client";

import { ProtectedRoute } from "@/components/common/ProtectedRoute";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Plus } from "lucide-react";
import { toast } from "sonner";
import productService, {
  Product,
  CreateProductRequest,
  UpdateProductRequest,
} from "@/service/product.service";
import importReceiptService, {
  CreateImportReceiptRequest, deliveryDay,
} from "@/service/import-receipt.service";
import branchService, { Branch } from "@/service/branch.service";
import categoryService, { Category } from "@/service/category.service";
import { useProductSearch } from "@/hooks/useProductSearch";
import { useAuthContext } from "@/contexts/auth-context";
import { ROUTES } from "@/configs/routes.config";
import {
  ImportItemsTable,
  ImportSummary,
  ConfirmDialog,
  ImportItem,
} from "@/components/import-receipt";
import { SmartProductInput } from "@/components/common/smart-product-input";
import {
  ProductFormModal,
  InventoryProductFormData,
} from "@/components/forms/product-form-modal";
import stockService from "@/service/stock.service";

export default function CreateImportReceiptPage() {
  return <ProtectedRoute allowedRoles={["admin", "manager"]}><NewImportReceipt /></ProtectedRoute>;
}

function NewImportReceipt() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("edit");
  const [revision, setRevision] = React.useState<number | null>(null);
  const [expectedDate, setExpectedDate] = React.useState("");
  const { user } = useAuthContext();
  const isAdmin = user?.role === "admin";
  const isManager = user?.role === "manager";
  // Chỉ Admin mới được tạo sản phẩm mới; Manager chỉ tạo phiếu nhập từ sản phẩm đã có
  const canCreateProduct = isAdmin;

  React.useEffect(() => {
    if (user && !isAdmin && !isManager) {
      toast.info("Nhân viên không có quyền tạo phiếu nhập hàng");
      router.replace("/trang-quan-ly/hoa-don/tao-moi");
    }
  }, [user, isManager, isAdmin, router]);

  const [branches, setBranches] = React.useState<Branch[]>([]);
  const [selectedBranch, setSelectedBranch] = React.useState<string>("");
  const [importItems, setImportItems] = React.useState<ImportItem[]>([]);
  const [supplier, setSupplier] = React.useState<{ id: string; name: string } | undefined>();
  const [originalSupplier, setOriginalSupplier] = React.useState({ id: "", name: "" });
  const [note, setNote] = React.useState("");
  const [showConfirmDialog, setShowConfirmDialog] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // States for product form modal
  const [showProductFormModal, setShowProductFormModal] = React.useState(false);
  const [categories, setCategories] = React.useState<Category[]>([]);
  const [isCreatingProduct, setIsCreatingProduct] = React.useState(false);

  React.useEffect(() => {
    const loadBranches = async () => {
      try {
        const response = await branchService.getAll();
        if (response.success && response.data) {
          setBranches(response.data);
          if (!isAdmin && user?.branchId) {
            setSelectedBranch(user.branchId);
          }
        }
      } catch {
        toast.error("Không thể tải danh sách chi nhánh");
      }
    };
    loadBranches();
  }, [user?.branchId, isAdmin]);

  React.useEffect(() => {
    const loadCategories = async () => {
      try {
        const response = await categoryService.getAll();
        if (response.success && response.data) {
          setCategories(response.data);
        }
      } catch {
        toast.error("Không thể tải danh sách loại sản phẩm");
      }
    };
    loadCategories();
  }, []);

  React.useEffect(() => {
    if (!editId) return;
    let active = true;
    importReceiptService.getById(editId).then(({ data }) => {
      if (!active) return;
      if (!data || data.status !== "pending" || data.isError || data.receivingBatches.length) {
        throw new Error("Phiếu đã thay đổi, vui lòng tải lại danh sách");
      }
      setSelectedBranch(typeof data.branchId === "string" ? data.branchId : data.branchId._id);
      setOriginalSupplier({ id: data.supplierId || "", name: data.supplierName || "" });
      setSupplier(undefined);
      setNote(data.note ?? "");
      setExpectedDate(deliveryDay(data.expectedDeliveryDate));
      setImportItems(data.listProduct.map(line => ({ ...line, unit: "", isImportPriceManual: true })));
      setRevision(data.revision);
    }).catch(error => {
      if (!active) return;
      toast.error(error.message);
      router.replace(ROUTES.IMPORTS);
    });
    return () => { active = false; };
  }, [editId, router]);

  // Load data from error receipt if fromError param exists
  React.useEffect(() => {
    const fromError = searchParams.get("fromError");
    if (editId || !fromError) return;

    const loadErrorReceiptData = async () => {
      try {
        // Get data from query params
        const branchId = searchParams.get("branchId");
        const supplierId = searchParams.get("supplierId");
        const note = searchParams.get("note");
        const productsJson = searchParams.get("products");

        if (branchId) setSelectedBranch(branchId);
        if (supplierId) setSupplier({ id: supplierId, name: searchParams.get("supplierName") || "" });
        if (note) setNote(note);

        if (productsJson) {
          const products = JSON.parse(decodeURIComponent(productsJson));

          // Load full product details for each item
          const loadedItems: ImportItem[] = [];
          const deletedProducts: string[] = [];

          for (const item of products) {
            try {
              const response = await productService.getById(item.productId);
              if (response.success && response.data) {
                const product = response.data;
                loadedItems.push({
                  productId: product._id,
                  productName: product.name,
                  barcode: product.barcode || "",
                  quantity: item.quantity,
                  importPrice: item.importPrice,
                  unit: product.unit,
                  image: product.images?.[0],
                  isImportPriceManual: true, // From error receipt, consider as manual
                });
              } else {
                // Product not found (deleted)
                deletedProducts.push(item.productId);
              }
            } catch (error) {
              // Product not found (deleted)
              deletedProducts.push(item.productId);
              console.error("Failed to load product:", item.productId, error);
            }
          }

          setImportItems(loadedItems);

          // Show appropriate message
          if (loadedItems.length > 0 && deletedProducts.length === 0) {
            toast.success(`Đã tải ${loadedItems.length} sản phẩm từ phiếu lỗi`);
          } else if (loadedItems.length > 0 && deletedProducts.length > 0) {
            toast.warning(
              `Đã tải ${loadedItems.length} sản phẩm. ${deletedProducts.length} sản phẩm đã bị xóa khỏi hệ thống.`,
              { duration: 5000 },
            );
          } else if (loadedItems.length === 0 && deletedProducts.length > 0) {
            toast.error(
              `Không thể tải sản phẩm. Tất cả ${deletedProducts.length} sản phẩm trong phiếu đã bị xóa khỏi hệ thống.`,
              { duration: 5000 },
            );
          }
        }
      } catch (error) {
        console.error("Failed to load error receipt data:", error);
        toast.error("Không thể tải dữ liệu từ phiếu lỗi");
      }
    };

    loadErrorReceiptData();
  }, [searchParams, editId]);



  const handleCreateNewProduct = () => {
    setShowProductFormModal(true);
  };

  const handleProductFormSubmit = async (
    data:
      | CreateProductRequest
      | UpdateProductRequest
      | InventoryProductFormData,
  ) => {
    setIsCreatingProduct(true);
    try {
      let createdProduct: Product | undefined;

      // Check if it's inventory creation (with branch selected)
      const inventoryData = data as InventoryProductFormData;
      const targetBranchId = inventoryData.branchId || selectedBranch || user?.branchId;
      if (targetBranchId) {
        // Create product + stock
        const noteVal = inventoryData.note || inventoryData.desc;
        const result = await stockService.createProductWithStock({
          name: inventoryData.name,
          barcode: inventoryData.barcode,
          categoryId: inventoryData.categoryId,
          unit: inventoryData.unit,
          currentSalePrice: inventoryData.currentSalePrice,
          status: inventoryData.status,
          desc: noteVal,
          note: noteVal,
          images: inventoryData.images,
          branchId: targetBranchId,
          salePrice: inventoryData.currentSalePrice, // Giá bán chi nhánh = giá niêm yết
          importPrice: inventoryData.importPrice,
        });

        createdProduct = result.data?.product ?? null;
      } else {
        // Normal creation
        const response = await productService.create(
          data as CreateProductRequest,
        );
        if (response.success && response.data) {
          createdProduct = response.data;
        } else {
          throw new Error(response.message || "Tạo sản phẩm thất bại");
        }
      }

      if (createdProduct) {
        toast.success("Tạo sản phẩm mới thành công!");

        // Auto add to import list
        setImportItems((prev) => [
          ...prev,
          {
            productId: createdProduct!._id,
            productName: createdProduct!.name,
            barcode: createdProduct!.barcode || "",
            quantity: 1,
            // If inventory mode, use the import price entered
            importPrice: (data as InventoryProductFormData).importPrice || 0,
            unit: createdProduct!.unit,
            image: createdProduct!.images?.[0],
            isImportPriceManual: true, // User entered in form
          },
        ]);

        setShowProductFormModal(false);
      } else {
        // Fallback success message but maybe failed to Auto add
        toast.success("Tạo sản phẩm thành công!");
        setShowProductFormModal(false);
      }
    } catch (error) {
      toast.error((error as Error).message || "Lỗi tạo sản phẩm");
    } finally {
      setIsCreatingProduct(false);
    }
  };

  const { searchProducts } = useProductSearch({ branchId: selectedBranch, isAdmin, includeCatalog: true });

  const handleProductSelect = React.useCallback(
    (product: Product) => {
      if (!product?._id) return;

      const existingIndex = importItems.findIndex(item => item.productId === product._id);
      if (existingIndex >= 0) {
        setImportItems((prev) =>
          prev.map((item, index) =>
            index === existingIndex
              ? { ...item, quantity: item.quantity + 1 }
              : item,
          ),
        );
        toast.success(`+1 ${product.name}`);
      } else {
        // Ưu tiên: lastImportPrice > currentSalePrice > 0
        const importPrice =
          product.lastImportPrice || product.currentSalePrice || 0;

        setImportItems((prev) => [
          ...prev,
          {
            productId: product._id,
            productName: product.name,
            barcode: product.barcode || "",
            quantity: 1,
            importPrice,
            unit: product.unit,
            image: product.images?.[0],
            isImportPriceManual: false, // Auto-filled price
          },
        ]);
        toast.success(`Đã thêm: ${product.name}`);
      }
    },
    [importItems],
  );

  const updateQuantity = (index: number, quantity: number) => {
    setImportItems(prev => prev.map((item, i) => i === index ? { ...item, quantity } : item));
  };

  const updateImportPrice = (index: number, importPrice: number) => {
    setImportItems(prev => prev.map((item, i) =>
      i === index ? { ...item, importPrice, isImportPriceManual: true } : item));
  };

  const removeItem = (index: number) => {
    setImportItems(prev => prev.filter((_, i) => i !== index));
  };

  const clearItems = React.useCallback(() => {
    setImportItems([]);
  }, []);

  const validateItems = React.useCallback(() => {
    if (importItems.length === 0) {
      toast.error("Vui lòng thêm ít nhất một sản phẩm");
      return false;
    }

    // Chấp nhận cả giá auto-fill (isImportPriceManual: false) và giá manual
    const invalidItems = importItems.filter(
      (item) => !Number.isFinite(item.importPrice) || item.importPrice < 0 || (!item.isImportPriceManual && !item.importPrice) || !Number.isSafeInteger(item.quantity) || item.quantity < 1
    );
    if (invalidItems.length > 0) {
      toast.error(
        `Kiểm tra số lượng và giá nhập của ${invalidItems
          .map((i) => i.productName)
          .join(", ")}`,
      );
      return false;
    }

    return true;
  }, [importItems]);

  const handleSubmitClick = React.useCallback(() => {
    if (validateItems()) {
      setShowConfirmDialog(true);
    }
  }, [validateItems]);

  const handleSubmit = React.useCallback(async () => {
    if (isSubmitting) return;
    if (isAdmin && !selectedBranch) {
      toast.error("Vui lòng chọn chi nhánh");
      return;
    }

    if (importItems.length === 0) {
      toast.error("Vui lòng thêm sản phẩm vào phiếu nhập");
      return;
    }

    setIsSubmitting(true);
    try {
      if (editId && revision === null) return;
      const receiptData: CreateImportReceiptRequest = {
        expectedDeliveryDate: expectedDate || null,
        ...(isAdmin && selectedBranch && { branchId: selectedBranch }),
        listProduct: importItems.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          importPrice: item.importPrice,
        })),
        ...(supplier && { supplierId: supplier.id || null }),
        ...(note?.trim() && { note: note.trim() }),
      };

      const response = editId && revision !== null
        ? await importReceiptService.edit(editId, receiptData, revision)
        : await importReceiptService.create(receiptData);

      if (response.success) {
        toast.success(editId ? "Đã cập nhật phiếu nhập" : "Tạo phiếu nhập thành công!");
        router.push(ROUTES.IMPORTS);
      } else {
        toast.error(response.message || "Tạo phiếu nhập thất bại");
      }
    } catch (error) {
      console.error("Submit error:", error);
      toast.error((error as Error).message || "Lỗi tạo phiếu nhập");
    } finally {
      setIsSubmitting(false);
    }
  }, [isAdmin, selectedBranch, importItems, supplier, note, router, editId, revision, expectedDate, isSubmitting]);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // F9 or Enter to submit
      if ((e.key === "F9" || e.key === "Enter") && importItems.length > 0) {
        const target = e.target as HTMLElement;

        // Bỏ qua nếu đang focus vào input/textarea VÀ có giá trị
        if (
          target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement
        ) {
          const inputValue = target.value?.trim() || "";
          if (inputValue.length > 0) return;
        }

        // Bỏ qua nếu đang trong contentEditable
        if (target.isContentEditable) return;

        e.preventDefault();
        e.stopPropagation();
        handleSubmitClick();
      }

      // Escape to close dialog
      if (e.key === "Escape" && showConfirmDialog) {
        setShowConfirmDialog(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [importItems.length, showConfirmDialog, handleSubmitClick]);

  return (
    <div className="flex flex-col h-full p-4 pt-0">
      {/* Header */}
      <div className="flex items-center gap-4 mb-4">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => router.push(ROUTES.IMPORTS)}
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="flex-1">
          <h1 className="text-xl font-semibold">{editId ? "Sửa phiếu nhập" : "Tạo phiếu nhập hàng"}</h1>
          <p className="text-sm text-muted-foreground">
            Tìm kiếm sản phẩm để thêm vào phiếu nhập
          </p>
        </div>
        {canCreateProduct && (
          <Button
            variant="outline"
            size="sm"
            onClick={handleCreateNewProduct}
            type="button"
          >
            <Plus className="mr-2 h-4 w-4" />
            <span className="hidden sm:inline">Thêm sản phẩm mới</span>
            <span className="sm:hidden">Thêm SP</span>
          </Button>
        )}
      </div>

      {/* Main Content */}
      <div className="flex flex-col lg:flex-row gap-4 flex-1 min-h-0">
        {/* Left Panel */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Search Section */}
          <div className="bg-muted/50 rounded-lg p-4 mb-4">
            <SmartProductInput
              key={isAdmin ? selectedBranch : user?.branchId}
              onProductSelect={handleProductSelect}
              searchFn={searchProducts}
              placeholder="Tìm kiếm theo tên hoặc mã sản phẩm..."
              autoFocus
            />
          </div>

          {/* Items Table */}
          <ImportItemsTable
            items={importItems}
            onUpdateQuantity={updateQuantity}
            onUpdatePrice={updateImportPrice}
            onRemove={removeItem}
            onClearAll={clearItems}
          />
        </div>

        {/* Right Panel - Summary */}
        <div className="lg:w-96 lg:flex-shrink-0">
          <ImportSummary
            items={importItems}
            branches={branches}
            selectedBranch={selectedBranch}
            onBranchChange={id => {
              if (supplier?.id && id !== selectedBranch) {
                setSupplier(undefined);
                toast.info("Vui lòng chọn lại nhà cung cấp cho chi nhánh mới");
              }
              setSelectedBranch(id);
            }}
            editing={!!editId}
            expectedDate={expectedDate}
            onExpectedDateChange={setExpectedDate}
            supplier={supplier ?? originalSupplier}
            onSupplierChange={setSupplier}
            note={note}
            onNoteChange={setNote}
            isAdmin={isAdmin}
            onSubmit={handleSubmitClick}
            disabled={isSubmitting || importItems.length === 0 || (isAdmin && !selectedBranch) || (!!editId && revision === null)}
          />
        </div>
      </div>

      <ConfirmDialog
        editing={!!editId}
        open={showConfirmDialog}
        onOpenChange={setShowConfirmDialog}
        items={importItems}
        supplierName={(supplier ?? originalSupplier).name}
        onConfirm={handleSubmit}
        isSubmitting={isSubmitting}
      />

      {/* Product form modal for creating new product */}
      <ProductFormModal
        open={showProductFormModal}
        onOpenChange={setShowProductFormModal}
        product={null}
        categories={categories}
        onSubmit={handleProductFormSubmit}
        isSubmitting={isCreatingProduct}
        isImportMode={true}
        isInventoryMode={true}
        branches={branches}
        isAdmin={isAdmin}
        defaultBranchId={selectedBranch}
      />
    </div>
  );
}
