"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertTriangle, Loader2, Tag } from "lucide-react";
import { toast } from "sonner";
import stockService, { BranchProduct } from "@/service/stock.service";
import { formatCurrency } from "@/utils/format.utils";

interface SalePriceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: BranchProduct | null;
  branchId?: string;
  onSuccess: () => void;
}

export function SalePriceDialog({
  open,
  onOpenChange,
  item,
  branchId,
  onSuccess,
}: SalePriceDialogProps) {
  const [priceInput, setPriceInput] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const productName =
    typeof item?.productId === "object" ? item.productId?.name : "Sản phẩm";
  const avgCost = item?.avgCost ?? 0;

  React.useEffect(() => {
    if (open && item) {
      setPriceInput(item.salePrice != null ? String(item.salePrice) : "");
    }
  }, [open, item]);

  const parsedPrice = Number(priceInput);
  const isValidPrice = priceInput.trim() !== "" && Number.isFinite(parsedPrice) && parsedPrice > 0;
  const isBelowCost = isValidPrice && avgCost > 0 && parsedPrice < avgCost;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item || !isValidPrice) {
      toast.error("Vui lòng nhập giá bán hợp lệ (lớn hơn 0)");
      return;
    }

    try {
      setSubmitting(true);
      const res = item.hasStockRecord === false
        ? await stockService.setProductSalePrice(item.productId._id, parsedPrice)
        : await stockService.updateSalePrice(item._id, parsedPrice, branchId);
      if (res.warning) {
        toast.warning(res.warning, { duration: 6000 });
      } else {
        toast.success("Đã cập nhật giá bán thành công");
      }
      onOpenChange(false);
      onSuccess();
    } catch (error: any) {
      toast.error(error?.message || "Cập nhật giá bán thất bại");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Tag className="h-5 w-5 text-primary" />
            Đặt / Đổi giá bán chi nhánh
          </DialogTitle>
          <DialogDescription>{productName}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3 rounded-lg bg-muted/50 p-3 text-sm">
            <div>
              <div className="text-muted-foreground text-xs">Giá bán hiện tại</div>
              <div className="font-semibold">
                {item?.salePrice != null ? formatCurrency(item.salePrice) : "Chưa đặt giá"}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground text-xs">Giá vốn bình quân</div>
              <div className="font-semibold">
                {avgCost > 0 ? formatCurrency(Math.round(avgCost)) : "—"}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="branch-sale-price">Giá bán mới (VNĐ) *</Label>
            <Input
              id="branch-sale-price"
              type="number"
              min={1}
              step="any"
              value={priceInput}
              onChange={(e) => setPriceInput(e.target.value)}
              placeholder="Nhập giá bán mới..."
              autoFocus
            />
          </div>

          {isBelowCost && (
            <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <strong>Cảnh báo:</strong> Giá bán mới ({formatCurrency(parsedPrice)}) đang thấp hơn giá vốn bình quân ({formatCurrency(Math.round(avgCost))}). Bạn vẫn có thể lưu nếu đây là chương trình khuyến mãi/xả hàng.
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={submitting || !isValidPrice}>
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Lưu giá bán
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
