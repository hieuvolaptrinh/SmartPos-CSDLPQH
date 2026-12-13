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
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import receiptService, { Receipt } from "@/service/receipt.service";
import { formatCurrency } from "@/utils/format.utils";

interface ReturnReceiptDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  receipt: Receipt | null;
  onSuccess: () => void;
}

export function ReturnReceiptDialog({
  open,
  onOpenChange,
  receipt,
  onSuccess,
}: ReturnReceiptDialogProps) {
  const [quantities, setQuantities] = React.useState<Record<string, number>>({});
  const [reason, setReason] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  // Aggregate items by productId so duplicate lines on a receipt are handled cleanly
  const aggregatedItems = React.useMemo(() => {
    if (!receipt?.listProduct) return [];
    const map = new Map<
      string,
      {
        productId: string;
        productName: string;
        bought: number;
        returned: number;
        salePrice: number;
      }
    >();
    for (const item of receipt.listProduct) {
      const pid =
        typeof item.productId === "object"
          ? (item.productId as any)._id
          : String(item.productId);
      const existing = map.get(pid);
      if (existing) {
        existing.bought += item.quantity;
        existing.returned += item.returnedQuantity || 0;
      } else {
        map.set(pid, {
          productId: pid,
          productName: item.productName,
          bought: item.quantity,
          returned: item.returnedQuantity || 0,
          salePrice: item.salePrice,
        });
      }
    }
    return Array.from(map.values());
  }, [receipt]);

  React.useEffect(() => {
    if (open) {
      setQuantities({});
      setReason("");
    }
  }, [open, receipt?._id]);

  if (!receipt) return null;

  const totalRefund = aggregatedItems.reduce((sum, item) => {
    const q = quantities[item.productId] || 0;
    return sum + q * item.salePrice;
  }, 0);

  const selectedItems = aggregatedItems
    .map((item) => ({
      productId: item.productId,
      quantity: quantities[item.productId] || 0,
    }))
    .filter((i) => i.quantity > 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedItems.length === 0) {
      toast.error("Vui lòng nhập số lượng trả cho ít nhất 1 sản phẩm");
      return;
    }

    try {
      setSubmitting(true);
      const res = await receiptService.returnItems(receipt._id, {
        items: selectedItems,
        reason: reason.trim(),
      });
      toast.success(
        res.message ||
          `Trả hàng thành công — Hoàn lại ${formatCurrency(totalRefund)}`
      );
      onOpenChange(false);
      onSuccess();
    } catch (error: any) {
      toast.error(error?.message || "Không thể xử lý trả hàng");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RotateCcw className="h-5 w-5 text-primary" />
            Trả hàng theo hóa đơn {receipt.code}
          </DialogTitle>
          <DialogDescription>
            Chọn số lượng sản phẩm khách trả lại. Tồn kho sẽ được hoàn lại đúng lô FIFO và trừ trực tiếp vào doanh thu.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="max-h-[260px] overflow-y-auto rounded-md border divide-y">
            {aggregatedItems.map((item) => {
              const remaining = Math.max(0, item.bought - item.returned);
              const val = quantities[item.productId] || 0;
              return (
                <div
                  key={item.productId}
                  className="flex items-center justify-between gap-3 p-3 text-sm"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-medium truncate">{item.productName}</div>
                    <div className="text-xs text-muted-foreground flex flex-wrap gap-2 mt-0.5">
                      <span>Giá: {formatCurrency(item.salePrice)}</span>
                      <span>• Đã mua: {item.bought}</span>
                      {item.returned > 0 && (
                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                          Đã trả: {item.returned}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Input
                      type="number"
                      min={0}
                      max={remaining}
                      step={1}
                      disabled={remaining === 0}
                      value={val === 0 ? "" : val}
                      placeholder="0"
                      onChange={(e) => {
                        const parsed = parseInt(e.target.value, 10);
                        const clamped = Number.isNaN(parsed)
                          ? 0
                          : Math.max(0, Math.min(remaining, parsed));
                        setQuantities((prev) => ({
                          ...prev,
                          [item.productId]: clamped,
                        }));
                      }}
                      className="w-20 text-right tabular-nums"
                    />
                    <span className="text-xs text-muted-foreground w-10">
                      / {remaining}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2.5 text-sm">
            <span className="font-medium">Tổng tiền hoàn trả cho khách</span>
            <span className="text-lg font-bold text-primary tabular-nums">
              {formatCurrency(totalRefund)}
            </span>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="return-reason">Lý do trả hàng</Label>
            <Textarea
              id="return-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ví dụ: Khách đổi ý, sản phẩm lỗi nhà sản xuất..."
              rows={2}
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
            <Button
              type="submit"
              disabled={submitting || selectedItems.length === 0}
            >
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Xác nhận trả hàng
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
