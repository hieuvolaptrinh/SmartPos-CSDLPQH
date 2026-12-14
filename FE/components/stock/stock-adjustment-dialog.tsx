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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import stockService, {
  AdjustmentReason,
  BranchProduct,
} from "@/service/stock.service";

export const ADJUSTMENT_REASON_LABELS: Record<AdjustmentReason, string> = {
  stocktake: "Kiểm kê kho",
  damaged: "Hàng hư hỏng / vỡ",
  lost: "Thất thoát / mất hàng",
  expired: "Hết hạn sử dụng",
  sample: "Hàng mẫu / nội bộ",
  other: "Lý do khác",
};

interface StockAdjustmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: BranchProduct | null;
  branchId?: string;
  onSuccess: () => void;
}

export function StockAdjustmentDialog({
  open,
  onOpenChange,
  item,
  branchId,
  onSuccess,
}: StockAdjustmentDialogProps) {
  const [newStock, setNewStock] = React.useState<string>("");
  const [reason, setReason] = React.useState<AdjustmentReason>("stocktake");
  const [sourceReceiptCode, setSourceReceiptCode] = React.useState("");
  const [note, setNote] = React.useState<string>("");
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (open && item) {
      setNewStock(String(item.stock ?? 0));
      setReason("stocktake");
      setNote("");
      setSourceReceiptCode("");
    }
  }, [open, item]);

  if (!item) return null;

  const currentStock = item.stock ?? 0;
  const parsedNewStock = Number(newStock);
  const isValidStock =
    newStock.trim() !== "" &&
    Number.isInteger(parsedNewStock) &&
    parsedNewStock >= 0;
  const diff = isValidStock ? parsedNewStock - currentStock : 0;

  const productName =
    typeof item.productId === "object" ? item.productId?.name : "Sản phẩm";
  const productCode =
    item.productCode ||
    (typeof item.productId === "object" ? item.productId?.barcode : "");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidStock) {
      toast.error("Tồn kho thực tế phải là số nguyên không âm");
      return;
    }
    if (parsedNewStock === currentStock) {
      toast.info("Số lượng tồn kho không thay đổi");
      onOpenChange(false);
      return;
    }

    try {
      setSubmitting(true);
      const extractedBranchId =
        branchId ||
        (typeof item.branchId === "object" ? item.branchId?._id : item.branchId);

      await stockService.update(item._id, {
        stock: parsedNewStock,
        expectedStock: currentStock,
        sourceReceiptCode: sourceReceiptCode.trim() || undefined,
        adjustmentReason: reason,
        adjustmentNote: note.trim(),
        ...(extractedBranchId ? { branchId: extractedBranchId } : {}),
      });

      toast.success(
        `Đã điều chỉnh tồn kho "${productName}" (${currentStock} → ${parsedNewStock})`
      );
      onOpenChange(false);
      onSuccess();
    } catch (error: any) {
      toast.error(error?.message || "Không thể điều chỉnh tồn kho");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>Kiểm kho / Điều chỉnh tồn</DialogTitle>
          <DialogDescription>
            Cập nhật tồn kho thực tế và ghi nhận vào lịch sử kiểm kho.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-lg border bg-muted/40 p-3 space-y-1">
            <div className="font-medium text-sm">{productName}</div>
            {productCode && (
              <div className="text-xs text-muted-foreground">
                Mã: {productCode}
              </div>
            )}
            <div className="text-xs text-muted-foreground pt-1">
              Tồn kho trên máy:{" "}
              <span className="font-semibold text-foreground">
                {currentStock}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="actual-stock">Tồn kho thực tế</Label>
              {isValidStock && diff !== 0 && (
                <Badge
                  variant={diff > 0 ? "default" : "destructive"}
                  className={diff > 0 ? "bg-emerald-600 hover:bg-emerald-600" : ""}
                >
                  Chênh lệch: {diff > 0 ? `+${diff}` : diff}
                </Badge>
              )}
            </div>
            <Input
              id="actual-stock"
              type="number"
              min={0}
              step={1}
              value={newStock}
              onChange={(e) => setNewStock(e.target.value)}
              placeholder="Nhập số lượng kiểm đếm thực tế"
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="source-import-receipt">Mã phiếu nhập liên quan (nếu có)</Label>
            <Input id="source-import-receipt" value={sourceReceiptCode}
              onChange={event => setSourceReceiptCode(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="adjustment-reason">Lý do điều chỉnh</Label>
            <Select
              value={reason}
              onValueChange={(v) => setReason(v as AdjustmentReason)}
            >
              <SelectTrigger id="adjustment-reason">
                <SelectValue placeholder="Chọn lý do" />
              </SelectTrigger>
              <SelectContent>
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

          <div className="space-y-2">
            <Label htmlFor="adjustment-note">Ghi chú chi tiết</Label>
            <Textarea
              id="adjustment-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ví dụ: Vỡ 2 sản phẩm khi sắp xếp kệ, kiểm kê cuối tuần..."
              rows={3}
              maxLength={500}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={submitting || !isValidStock}>
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Lưu điều chỉnh
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
