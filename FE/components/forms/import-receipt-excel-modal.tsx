"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import exportService from "@/service/export.service";
import importReceiptService, { ImportReceiptPreview } from "@/service/import-receipt.service";
import { formatCurrency } from "@/utils/format.utils";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

const money = (amount?: number | null) => amount == null ? "—" : formatCurrency(amount);

export function ImportReceiptExcelModal({ open, onOpenChange, onSuccess }: Props) {
  const busy = useRef(false);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState<{ file: File; key: string; preview: ImportReceiptPreview } | null>(null);
  const [applyPrices, setApplyPrices] = useState(false);

  const changeOpen = (next: boolean) => {
    if (busy.current) return;
    if (!next) {
      setDraft(null);
      setApplyPrices(false);
    }
    onOpenChange(next);
  };

  const selectFile = async (file?: File) => {
    if (!file || busy.current) return;
    setDraft(null);
    setApplyPrices(false);
    if (!/\.(xlsx|xls|csv)$/i.test(file.name) || !file.size || file.size > 5 * 1024 * 1024) {
      toast.error("Chọn file .xlsx, .xls hoặc .csv có dữ liệu, tối đa 5 MB");
      return;
    }
    busy.current = true;
    setLoading(true);
    try {
      const result = await importReceiptService.previewExcel(file);
      setDraft({ file, key: crypto.randomUUID(), preview: result.data });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể đọc file nhập hàng");
    } finally {
      busy.current = false;
      setLoading(false);
    }
  };

  const createDraft = async () => {
    if (!draft || draft.preview.validationErrors.length || busy.current) return;
    busy.current = true;
    setLoading(true);
    try {
      const response = await importReceiptService.importExcel(draft.file, applyPrices, draft.key);
      toast.success(response.message || "Đã tạo phiếu chờ xác nhận");
      setDraft(null);
      onOpenChange(false);
      onSuccess();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể tạo phiếu nhập");
    } finally {
      busy.current = false;
      setLoading(false);
    }
  };

  const downloadTemplate = async () => {
    try {
      exportService.downloadBlob(await exportService.downloadTemplate(), "mau-nhap-kho.xlsx");
    } catch {
      toast.error("Không thể tải file mẫu");
    }
  };

  const preview = draft?.preview;
  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl" showCloseButton={!loading}>
      <DialogHeader>
        <DialogTitle>Tạo phiếu nhập từ Excel</DialogTitle>
        <DialogDescription>Dùng mã sản phẩm đã có trong danh mục. Tồn kho thay đổi khi bạn xác nhận phiếu.</DialogDescription>
      </DialogHeader>
      <div className="flex flex-wrap items-center gap-2">
        <Input aria-label="File nhập hàng" type="file" accept=".xlsx,.xls,.csv" disabled={loading}
          onChange={event => { void selectFile(event.target.files?.[0]); event.target.value = ""; }} className="flex-1" />
        <Button variant="outline" onClick={downloadTemplate}>Tải mẫu</Button>
      </div>
      {preview && <>
        <p className="text-sm">{preview.total} dòng · {money(preview.totalAmount)}</p>
        {preview.validationErrors.length > 0 && <ul role="alert" className="list-disc space-y-1 pl-5 text-sm text-destructive">
          {preview.validationErrors.map((error, index) => <li key={index}>{error}</li>)}
        </ul>}
        <Table>
          <TableHeader><TableRow>
            {["Mã hàng", "Sản phẩm", "Số lượng", "Giá nhập", "Giá hiện tại", "Giá bán trong file"].map(label =>
              <TableHead key={label}>{label}</TableHead>)}
          </TableRow></TableHeader>
          <TableBody>{preview.items.map(item => <TableRow key={item.row}>
            <TableCell>{item.barcode || "—"}</TableCell><TableCell>{item.name || "—"}</TableCell>
            <TableCell>{item.quantity ?? "—"}</TableCell><TableCell>{money(item.importPrice)}</TableCell>
            <TableCell>{money(item.currentPrice)}</TableCell>
            <TableCell>
              {money(item.salePrice)}
              {item.salePrice != null && item.projectedAvgCost != null && item.salePrice < item.projectedAvgCost && (
                <div className="text-xs text-amber-700">Thấp hơn vốn dự kiến {money(Math.round(item.projectedAvgCost))}</div>
              )}
            </TableCell>
          </TableRow>)}</TableBody>
        </Table>
        {preview.items.some(item => item.salePrice !== null) && <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={applyPrices} onCheckedChange={value => setApplyPrices(value === true)} />
          Áp dụng giá bán trong file khi xác nhận phiếu
        </label>}
      </>}
      <div className="flex justify-end gap-2">
        <Button variant="outline" disabled={loading} onClick={() => changeOpen(false)}>Đóng</Button>
        <Button disabled={loading || !preview || !!preview.validationErrors.length} onClick={createDraft}>
          {loading ? "Đang xử lý…" : "Tạo phiếu chờ xác nhận"}
        </Button>
      </div>
    </DialogContent>
  </Dialog>;
}
