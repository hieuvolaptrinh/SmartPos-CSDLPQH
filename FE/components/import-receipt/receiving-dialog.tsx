"use client";

import { useRef, useState } from "react";
import { FetchError } from "@/service/api.service";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import service, { BatchLine, deliveryDay, ImportReceipt } from "@/service/import-receipt.service";
import { formatCurrency } from "@/utils/format.utils";

export type ReceivingAction = "receive" | "close" | "date";

interface Props {
  receipt: ImportReceipt;
  action: ReceivingAction;
  onClose: () => void;
  onSaved: () => void;
}

const titles = { receive: "Nhập hàng theo đợt", close: "Chốt thiếu", date: "Ngày dự kiến giao" };
const labels = { receive: "Lưu đợt nhập", close: "Chốt theo thực nhận", date: "Lưu ngày giao" };

export function ReceivingDialog({ receipt, action, onClose, onSaved }: Props) {
  const [lines, setLines] = useState<BatchLine[]>(() => receipt.listProduct.map((item, lineIndex) => ({
    productId: item.productId, lineIndex, quantity: 0, importPrice: item.importPrice,
    rejectedQuantity: 0, rejectReason: "",
  })).filter(line => receipt.listProduct[line.lineIndex].remainingQuantity > 0));
  const [note, setNote] = useState("");
  const [date, setDate] = useState(deliveryDay(receipt.expectedDeliveryDate));
  const [saving, setSaving] = useState(false);
  const request = useRef({ payload: "", id: "" });
  const remaining = (line: BatchLine) => receipt.listProduct[line.lineIndex].remainingQuantity;
  const invalid = (line: BatchLine) =>
    !Number.isSafeInteger(line.quantity) || line.quantity < 0 || line.quantity > remaining(line) ||
    !Number.isSafeInteger(line.rejectedQuantity) || line.rejectedQuantity < 0 ||
    !Number.isFinite(line.importPrice) || line.importPrice < 0;
  const total = lines.reduce((sum, line) => sum + line.quantity, 0);
  const amount = lines.reduce((sum, line) => sum + line.quantity * line.importPrice, 0);
  const rejected = lines.reduce((sum, line) => sum + line.rejectedQuantity, 0);
  const disabled = saving || (action === "close" && note.trim().length < 3) ||
    (action === "receive" && (lines.some(invalid) || !Number.isFinite(amount) || !(total || rejected)));

  function change(line: BatchLine, patch: Partial<BatchLine>) {
    setLines(prev => prev.map(item => item.lineIndex === line.lineIndex ? { ...item, ...patch } : item));
  }

  async function save() {
    if (disabled) return;
    setSaving(true);
    try {
      if (action === "receive") {
        const items = lines.filter(line => line.quantity || line.rejectedQuantity);
        const payload = JSON.stringify({ items, note });
        if (request.current.payload !== payload) request.current = { payload, id: crypto.randomUUID() };
        const result = await service.receiveBatch(receipt._id, {
          revision: receipt.revision, requestId: request.current.id, items, note,
        });
        toast.success(`Đã ghi nhận ${result.data?.batch.batchCode ?? "đợt giao"}`);
      } else if (action === "close") {
        await service.closeShort(receipt._id, note.trim(), receipt.revision);
        toast.success("Đã chốt phiếu theo số lượng thực nhận");
      } else {
        await service.changeExpectedDate(receipt._id, date || null, receipt.revision);
        toast.success("Đã cập nhật ngày giao");
      }
      onSaved();
    } catch (error) {
      if (error instanceof FetchError && error.statusCode === 409) onSaved();
      toast.error(error instanceof Error ? error.message : "Không thể cập nhật phiếu");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}>
      <DialogContent showCloseButton={!saving}
        className={`flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:p-0 ${action === "receive" ? "sm:max-w-4xl" : "sm:max-w-lg"}`}>
        <DialogHeader className="border-b p-5 pr-10 text-left">
          <DialogTitle>{titles[action]} · {receipt.code}</DialogTitle>
          <DialogDescription>
            {[typeof receipt.branchId === "object" && receipt.branchId?.branchName, receipt.supplierName,
              `Còn thiếu ${lines.reduce((sum, line) => sum + remaining(line), 0)} sản phẩm`].filter(Boolean).join(" · ")}
          </DialogDescription>
        </DialogHeader>
        <fieldset disabled={saving} className="min-h-0 min-w-0 space-y-4 overflow-y-auto p-5 text-sm">
          {action === "date" && (
            <label className="block">Ngày giao dự kiến
              <Input type="date" className="mt-2" value={date} onChange={e => setDate(e.target.value)} />
            </label>
          )}
          {action === "close" && (
            <>
              <p className="rounded-md bg-amber-50 p-3 text-amber-900">Phiếu sẽ hoàn thành với số hàng đã nhận. Sau khi chốt, bạn không thể nhập thêm.</p>
              {lines.map(line => <div className="flex justify-between gap-4" key={line.lineIndex}>
                <span>{receipt.listProduct[line.lineIndex].productName}</span>
                <strong className="shrink-0">Thiếu {remaining(line)}</strong>
              </div>)}
            </>
          )}
          {action === "receive" && (
            <>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => setLines(lines.map(line => ({ ...line, quantity: remaining(line) })))}>
                  Điền đủ phần còn lại
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setLines(lines.map(line => ({ ...line, quantity: 0, rejectedQuantity: 0, rejectReason: "" })))}>
                  Đặt về 0
                </Button>
              </div>
              {lines.map(line => {
                const item = receipt.listProduct[line.lineIndex];
                return (
                  <div key={line.lineIndex} className="space-y-2 border-b pb-4">
                    <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[2fr_1fr_1.25fr_1fr_1.2fr]">
                      <div className="col-span-2 sm:col-span-1">
                        <p className="font-medium">{item.productName}</p>
                        <p className="text-xs text-muted-foreground">{item.barcode} · Dòng {line.lineIndex + 1}</p>
                        <p className="mt-1 text-xs">Đã nhận {item.receivedQuantity}/{item.quantity} · <b>Thiếu {remaining(line)}</b></p>
                      </div>
                      <label>Nhận đợt này
                        <Input className="mt-1" type="number" min={0} max={remaining(line)} value={line.quantity || ""}
                          placeholder="0" onChange={e => change(line, { quantity: Number(e.target.value) })} />
                      </label>
                      <label>Giá nhập
                        <Input className="mt-1" type="number" min={0} value={Number.isFinite(line.importPrice) ? line.importPrice : ""}
                          onChange={e => change(line, { importPrice: e.target.valueAsNumber })} />
                      </label>
                      <label>Từ chối
                        <Input className="mt-1" type="number" min={0} value={line.rejectedQuantity || ""} placeholder="0"
                          onChange={e => change(line, { rejectedQuantity: Number(e.target.value), ...(!Number(e.target.value) && { rejectReason: "" }) })} />
                      </label>
                      <div className="pb-2 text-right font-medium">{invalid(line) ? "—" : formatCurrency(line.quantity * line.importPrice)}</div>
                    </div>
                    {line.rejectedQuantity > 0 && <Input maxLength={300} placeholder="Lý do từ chối (tùy chọn)"
                      aria-label="Lý do từ chối" value={line.rejectReason} onChange={e => change(line, { rejectReason: e.target.value })} />}
                    {invalid(line) && <p className="text-destructive">Kiểm tra giá nhập và số lượng nguyên. Tối đa {remaining(line)} sản phẩm được nhận.</p>}
                  </div>
                );
              })}
            </>
          )}
          {action !== "date" && <label className="block">
            {action === "close" ? "Lý do chốt thiếu (tối thiểu 3 ký tự)" : "Ghi chú đợt giao"}
            <Textarea className="mt-2" value={note} onChange={e => setNote(e.target.value)} maxLength={500} rows={2} />
          </label>}
        </fieldset>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t p-4">
          {action === "receive" && <div className="mr-auto flex w-full items-center justify-between text-sm sm:block sm:w-auto">
            Nhận {total} · Từ chối {rejected}
            <div className="text-lg font-semibold text-primary">{Number.isFinite(amount) ? formatCurrency(amount) : "—"}</div>
          </div>}
          <Button disabled={saving} variant="outline" onClick={onClose}>Đóng</Button>
          <Button disabled={disabled} onClick={save}>{saving ? "Đang lưu…" : labels[action]}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
