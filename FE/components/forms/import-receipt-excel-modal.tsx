"use client";

import { SupplierPicker, emptyChoice } from "@/components/import-receipt/supplier-controls";
import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import exportService from "@/service/export.service";
import importReceiptService, { ImportReceiptPreview } from "@/service/import-receipt.service";
import { formatCurrency } from "@/utils/format.utils";

import type { Branch } from "@/service/branch.service";

interface Props {
  branches?: Branch[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

const money = (amount?: number | null) => amount == null ? "—" : formatCurrency(amount);
const PAGE_SIZE = 12;
const numberFormat = new Intl.NumberFormat("vi-VN");

export function ImportReceiptExcelModal({ open, onOpenChange, onSuccess, branches }: Props) {
  const [supplier, setSupplier] = useState(emptyChoice);
  const [branchId, setBranchId] = useState("");
  const busy = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<"reading" | "importing" | null>(null);
  const [draft, setDraft] = useState<{ file: File; key: string; preview: ImportReceiptPreview } | null>(null);
  const [applyPrices, setApplyPrices] = useState(true);
  const [page, setPage] = useState(0);
  const loading = status !== null;

  const changeOpen = (next: boolean) => {
    if (busy.current) return;
    if (!next) {
      setSupplier(emptyChoice);
      setDraft(null);
    }
    onOpenChange(next);
  };

  const selectFile = async (file?: File) => {
    if (!file || busy.current) return;
    if (branches && !branchId) {
      toast.error("Vui lòng chọn chi nhánh trước khi tải tệp");
      return;
    }
    if (!/\.(xlsx|xls|csv)$/i.test(file.name) || !file.size || file.size > 5 * 1024 * 1024) {
      toast.error("Chọn file .xlsx, .xls hoặc .csv có dữ liệu, tối đa 5 MB");
      return;
    }
    busy.current = true;
    setStatus("reading");
    setDraft(null);
    setApplyPrices(true);
    try {
      const result = await importReceiptService.previewExcel(file, branchId);
      if (!result.data) throw new Error("File chưa có dữ liệu nhập hàng");
      setPage(0);
      setDraft({ file, key: crypto.randomUUID(), preview: result.data });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể đọc file nhập hàng");
    } finally {
      busy.current = false;
      setStatus(null);
    }
  };

  const importStock = async () => {
    if (!draft || draft.preview.validationErrors.length || busy.current) return;
    busy.current = true;
    setStatus("importing");
    try {
      const response = await importReceiptService.importExcel(draft.file, !branches && hasSalePrices && applyPrices, draft.key, branchId, supplier.id);
      const warnings = response.data?.priceWarnings ?? [];
      const code = response.data?.code;
      const message = code ? `Đã nhập kho theo phiếu ${code}` : "Đã nhập kho";
      if (warnings.length) {
        toast.warning(message, { description: `Có ${warnings.length} lưu ý về giá bán. Xem chi tiết trong phiếu nhập.` });
      } else {
        toast.success(message);
      }
      setDraft(null);
      setSupplier(emptyChoice);
      onOpenChange(false);
      onSuccess();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể nhập kho");
    } finally {
      busy.current = false;
      setStatus(null);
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
  const totalRows = preview?.items.length ?? 0;
  const start = page * PAGE_SIZE;
  const end = Math.min(start + PAGE_SIZE, totalRows);
  const hasSalePrices = preview?.items.some(item => item.salePrice != null) ?? false;
  const errors = preview?.validationErrors ?? [];

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent
        className="flex max-h-[calc(100dvh-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-h-[calc(100dvh-3rem)] sm:max-w-4xl sm:p-0"
        showCloseButton={!loading}
      >
        <DialogHeader className="shrink-0 border-b px-4 py-4 pr-12 text-left sm:px-6 sm:pr-14">
          <DialogTitle>Tạo phiếu nhập từ Excel</DialogTitle>
          <DialogDescription>Kiểm tra số lượng và giá nhập. Bấm Nhập kho để ghi nhận hàng ngay.</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 overflow-y-auto px-4 py-4 sm:px-6" aria-busy={loading}>
          {branches && (
            <label className="mb-3 block text-sm font-medium">Chi nhánh nhận hàng
              <select className="mt-1 block w-full rounded-md border bg-background p-2" value={branchId}
                disabled={loading} onChange={event => { setSupplier(emptyChoice); setBranchId(event.target.value); setDraft(null); }}>
                <option value="">Chọn chi nhánh</option>
                {branches.map(branch => <option key={branch._id} value={branch._id}>{branch.branchName}</option>)}
              </select>
            </label>
          )}
          <fieldset disabled={loading} className="mb-3 space-y-1">
            <legend className="text-sm font-medium">Nhà cung cấp cho cả tệp</legend>
            <SupplierPicker branch={branchId} value={supplier} onChange={setSupplier} />
          </fieldset>
          <input
            ref={fileInput}
            aria-label="File nhập hàng"
            type="file"
            accept=".xlsx,.xls,.csv"
            disabled={loading}
            hidden
            onChange={event => {
              void selectFile(event.currentTarget.files?.[0]);
              event.currentTarget.value = "";
            }}
          />
          <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/25 p-3 sm:flex-nowrap">
            <div className="flex min-w-0 flex-1 basis-full items-center gap-3 sm:basis-auto">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-md border bg-background text-primary">
                <FileSpreadsheet aria-hidden="true" className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium" title={draft?.file.name}>
                  {draft?.file.name ?? "Chưa chọn tệp nhập hàng"}
                </p>
                <p className="text-xs text-muted-foreground" role="status">
                  {status === "reading" ? "Đang đọc tệp…" : ".xlsx, .xls hoặc .csv · Tối đa 5 MB"}
                </p>
              </div>
            </div>
            <Button size="sm" variant="outline" disabled={loading} onClick={() => fileInput.current?.click()}>
              {status === "reading" ? <Loader2 className="animate-spin" /> : <Upload />}
              {draft ? "Đổi tệp" : "Chọn tệp"}
            </Button>
            <Button size="sm" variant="ghost" disabled={loading} onClick={downloadTemplate}>
              <Download /> Tải mẫu
            </Button>
          </div>

          {preview && (
            <section className="mt-4 space-y-3" aria-label="Xem trước phiếu nhập">
              <dl className="grid grid-cols-2 divide-x divide-y rounded-lg border text-sm sm:grid-cols-3 sm:divide-y-0 [&>div]:px-3 [&>div]:py-2.5">
                <div><dt className="text-xs text-muted-foreground">Dòng hàng</dt><dd className="font-semibold tabular-nums">{numberFormat.format(preview.total)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Tổng số lượng</dt><dd className="font-semibold tabular-nums">{numberFormat.format(preview.totalQuantity)}</dd></div>
                <div className="col-span-2 !border-l-0 sm:col-span-1 sm:!border-l"><dt className="text-xs text-muted-foreground">Tổng tiền nhập</dt><dd className="font-semibold text-primary tabular-nums">{money(preview.totalAmount)}</dd></div>
              </dl>

              {errors.length > 0 && (
                <div role="alert" className="rounded-lg border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive">
                  <p className="font-semibold">{numberFormat.format(errors.length)} lỗi cần sửa trong tệp</p>
                  <ul className="mt-1 max-h-28 list-disc space-y-1 overflow-y-auto break-words pl-5">
                    {errors.map((error, index) => <li key={index}>{error}</li>)}
                  </ul>
                </div>
              )}

              <div className="rounded-lg border">
                {totalRows > PAGE_SIZE && (
                  <nav aria-label="Phân trang dữ liệu nhập" className="flex items-center justify-between gap-2 border-b px-2 py-2 sm:px-3">
                    <p aria-live="polite" className="text-xs text-muted-foreground">Dòng {numberFormat.format(start + 1)}–{numberFormat.format(end)} / {numberFormat.format(totalRows)}</p>
                    <div className="flex items-center gap-1">
                      <Button size="icon-sm" variant="outline" aria-label="Trang trước" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft /></Button>
                      <Button size="icon-sm" variant="outline" aria-label="Trang sau" disabled={end === totalRows} onClick={() => setPage(page + 1)}><ChevronRight /></Button>
                    </div>
                  </nav>
                )}
                <Table className="table-fixed text-xs sm:text-sm">
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col" className="min-w-0 whitespace-normal px-2 normal-case tracking-normal sm:px-3">Sản phẩm</TableHead>
                      <TableHead scope="col" className="w-[12%] whitespace-normal px-1 text-right normal-case tracking-normal sm:w-[12%] sm:px-3"><span className="sm:hidden" aria-hidden="true">SL</span><span className="sr-only sm:not-sr-only">Số lượng</span></TableHead>
                      <TableHead scope="col" className="w-[23%] whitespace-normal px-1 text-right normal-case tracking-normal sm:w-[18%] sm:px-3">Giá nhập</TableHead>
                      {hasSalePrices && <TableHead scope="col" className="w-[26%] whitespace-normal px-2 text-right normal-case tracking-normal sm:w-[24%] sm:px-3">Giá bán trong tệp</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.items.slice(start, end).map(item => (
                      <TableRow key={item.row}>
                        <TableCell className="whitespace-normal px-2 py-2 align-top sm:px-3">
                          <p className="font-medium [overflow-wrap:anywhere]">{item.name || "—"}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground [overflow-wrap:anywhere]">{item.barcode || `Dòng ${item.row}`}</p>
                        </TableCell>
                        <TableCell className="whitespace-normal px-1 py-2 text-right align-top tabular-nums [overflow-wrap:anywhere] sm:px-3">{item.quantity == null ? "—" : numberFormat.format(item.quantity)}</TableCell>
                        <TableCell className="whitespace-normal px-1 py-2 text-right align-top tabular-nums [overflow-wrap:anywhere] sm:px-3">{money(item.importPrice)}</TableCell>
                        {hasSalePrices && (
                          <TableCell className="whitespace-normal px-2 py-2 text-right align-top tabular-nums [overflow-wrap:anywhere] sm:px-3">
                            <p className="font-medium">{item.salePrice == null ? "Giữ nguyên" : money(item.salePrice)}</p>
                            {item.salePrice != null && item.salePrice !== item.currentPrice && (
                              <p className="mt-0.5 text-muted-foreground">Hiện tại {money(item.currentPrice)}</p>
                            )}
                            {item.salePrice != null && item.projectedAvgCost != null && item.salePrice < item.projectedAvgCost && (
                              <p className="mt-0.5 text-amber-700 dark:text-amber-400">
                                Dưới vốn dự kiến <span className="inline-block">{money(Math.round(item.projectedAvgCost))}</span>
                              </p>
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </section>
          )}
        </div>

        <div className="flex shrink-0 flex-col gap-3 border-t bg-background px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          {branches && hasSalePrices && <p className="text-sm">Giá bán do quản lý chi nhánh cập nhật riêng.</p>}
          {!branches && hasSalePrices && (
            <div className="min-w-0 space-y-1">
              <label className="flex items-center gap-2 text-sm font-medium">
                <Checkbox disabled={loading} checked={applyPrices} aria-describedby="excel-sale-price-help" onCheckedChange={value => setApplyPrices(value === true)} />
                Áp dụng giá bán trong tệp khi nhập kho
              </label>
              <p id="excel-sale-price-help" className="pl-6 text-xs text-muted-foreground">
                {applyPrices ? "Giá trong tệp sẽ cập nhật cho chi nhánh. Ô trống giữ giá hiện tại." : "Giữ giá bán hiện tại của chi nhánh."}
              </p>
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-2 sm:ml-auto sm:shrink-0">
            <Button variant="outline" disabled={loading} onClick={() => changeOpen(false)}>Đóng</Button>
            <Button disabled={loading || totalRows === 0 || errors.length > 0} onClick={importStock}>
              {status === "importing" && <Loader2 className="animate-spin" />}
              {status === "importing" ? "Đang nhập kho…" : "Nhập kho"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
