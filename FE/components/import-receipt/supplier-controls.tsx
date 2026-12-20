"use client";

import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supplierService as service, type Supplier, type Choice } from "@/service/supplier.service";
import type { ImportReceipt } from "@/service/import-receipt.service";

export const failure = (e: unknown) =>
  toast.error(e instanceof Error ? e.message : "Không thể cập nhật nhà cung cấp");
export const selectClass = "h-9 max-w-full rounded-md border bg-background px-3 text-sm";
export const emptyChoice = { id: "", name: "" };

export function useSuppliers(branch: string, search: string, status: string, page: number) {
  const [result, setResult] = useState<{ rows: Supplier[]; total: number }>();
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let current = true;
    const timer = setTimeout(async () => {
      setResult(undefined);
      try {
        const res = await service.list(branch, search, status, page);
        if (current) setResult(res.data);
      } catch (e) {
        if (current) {
          failure(e);
          setResult({ rows: [], total: 0 });
        }
      }
    }, 200);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [branch, search, status, page, version]);
  return { result, refresh: () => setVersion((v) => v + 1) };
}

export function SupplierForm({
  item,
  close,
  saved,
}: {
  item?: Supplier;
  close: () => void;
  saved: (s: Supplier) => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-auto">
        <DialogHeader>
          <DialogTitle>{item ? "Sửa " + item.code : "Thêm nhà cung cấp"}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (busy) return;
            const form = new FormData(e.currentTarget);
            const read = (key: string) => String(form.get(key) || "").trim();
            const profile = {
              name: read("name"),
              phone: read("phone"),
              address: read("address"),
              note: read("note"),
            };
            if (!profile.name) return toast.error("Vui lòng nhập tên nhà cung cấp");
            setBusy(true);
            try {
              const matches = await Promise.all(
                [profile.name, profile.phone].filter(Boolean).map((q) => service.list("", q)),
              );
              const duplicate = matches
                .flatMap((r) => r.data.rows)
                .find(
                  (s) =>
                    s._id !== item?._id &&
                    (s.name.toLowerCase() === profile.name.toLowerCase() ||
                      (profile.phone && profile.phone === s.phone)),
                );
              if (
                duplicate &&
                !window.confirm("Có thể trùng với " + duplicate.code + " · " + duplicate.name + ". Vẫn lưu?")
              )
                return;
              saved((await service.save(profile, item?._id)).data);
              toast.success("Đã lưu nhà cung cấp");
              close();
            } catch (err) {
              failure(err);
            } finally {
              setBusy(false);
            }
          }}
        >
          {(
            [
              ["name", "Tên nhà cung cấp *", 200],
              ["phone", "Điện thoại", 30],
              ["address", "Địa chỉ", 300],
              ["note", "Ghi chú", 500],
            ] as const
          ).map(([key, label, max]) => (
            <label key={key} className="block text-sm">
              {label}
              <Input
                className="mt-1"
                name={key}
                required={key === "name"}
                maxLength={max}
                defaultValue={item?.[key]}
              />
            </label>
          ))}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={close}>
              Hủy
            </Button>
            <Button disabled={busy}>{busy ? "Đang lưu…" : "Lưu nhà cung cấp"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Choices({ branch, pick }: { branch: string; pick: (value: Choice) => void }) {
  const [search, setSearch] = useState("");
  const { result } = useSuppliers(branch, search, "active", 1);
  return (
    <div className="space-y-1 rounded-md border p-2">
      <Input
        aria-label="Tìm nhà cung cấp"
        placeholder="Tên, mã hoặc điện thoại"
        value={search}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault();
        }}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div className="max-h-36 overflow-auto text-sm">
        {result?.rows.map((s) => (
          <button
            type="button"
            key={s._id}
            className="block w-full rounded p-2 text-left hover:bg-muted"
            onClick={() => pick({ id: s._id, name: s.name })}
          >
            {s.name}
            <span className="block text-xs text-muted-foreground">
              {s.code} · {s.phone || s.address}
            </span>
          </button>
        ))}
        {!result
          ? "Đang tìm…"
          : !result.total
            ? "Không tìm thấy nhà cung cấp"
            : result.total > 20
              ? "Nhập thêm để thu hẹp kết quả"
              : null}
      </div>
    </div>
  );
}

export function SupplierPicker({
  branch,
  value,
  onChange,
}: {
  branch: string;
  value: Choice;
  onChange: (value: Choice) => void;
}) {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const pick = (choice: Choice) => {
    onChange(choice);
    setOpen(false);
  };
  return (
    <div className="space-y-2">
      <div className="flex gap-1">
        <Button
          type="button"
          variant="outline"
          className="min-w-0 flex-1 justify-start font-normal"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <span className="truncate">{value.name || "Chọn nhà cung cấp (tùy chọn)"}</span>
        </Button>
        {!!value.name && (
          <Button type="button" size="icon" variant="ghost" title="Bỏ chọn" onClick={() => pick(emptyChoice)}>
            <X />
          </Button>
        )}
        <Button
          type="button"
          size="icon"
          variant="outline"
          title="Thêm nhà cung cấp"
          onClick={() => setCreating(true)}
        >
          <Plus />
        </Button>
      </div>
      {open && <Choices key={branch} branch={branch} pick={pick} />}
      {creating && (
        <SupplierForm close={() => setCreating(false)} saved={(s) => pick({ id: s._id, name: s.name })} />
      )}
    </div>
  );
}

export function ReceiptSupplier({ receipt, onSaved }: { receipt: ImportReceipt; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [inactive, setInactive] = useState(false);
  const branch = typeof receipt.branchId === "string" ? receipt.branchId : receipt.branchId._id;
  const [value, setValue] = useState({ id: receipt.supplierId || "", name: receipt.supplierName || "" });
  useEffect(() => {
    if (!receipt.supplierId) return;
    let current = true;
    service
      .get(receipt.supplierId, branch)
      .then((r) => {
        if (current) setInactive(!r.data.available);
      })
      .catch(failure);
    return () => {
      current = false;
    };
  }, [branch, receipt.supplierId]);
  return (
    <div className="space-y-2 text-sm">
      {inactive && <span className="mr-2 text-amber-700">Nhà cung cấp đã ngừng dùng</span>}
      {!receipt.supplierId && <span className="mr-2 text-muted-foreground">Chưa xác định</span>}
      {!receipt.isError && !["cancelled", "processing"].includes(receipt.status) && (
        <Button type="button" variant="outline" size="sm" onClick={() => setEditing(!editing)}>
          {editing ? "Đóng" : "Cập nhật nhà cung cấp"}
        </Button>
      )}
      {editing && (
        <fieldset disabled={busy} className="space-y-2 rounded-lg border p-3">
          <SupplierPicker branch={branch} value={value} onChange={setValue} />
          <p>Thay đổi áp dụng cho toàn phiếu và báo cáo các kỳ liên quan. Tồn kho giữ nguyên.</p>
          <Button
            type="button"
            disabled={
              busy || (value.id === (receipt.supplierId || "") && value.name === (receipt.supplierName || ""))
            }
            onClick={async () => {
              setBusy(true);
              try {
                await service.assign(receipt, value.id);
                toast.success("Đã cập nhật nhà cung cấp");
                onSaved();
              } catch (e) {
                failure(e);
              } finally {
                setBusy(false);
              }
            }}
          >
            Lưu thay đổi
          </Button>
        </fieldset>
      )}
      {!!receipt.supplierHistory?.length && (
        <details>
          <summary className="cursor-pointer">
            Lịch sử đổi nhà cung cấp ({receipt.supplierHistory.length})
          </summary>
          {receipt.supplierHistory.map((h, i) => (
            <p key={i} className="mt-2 break-words">
              {h.fromName || "Chưa xác định"} → {h.toName || "Chưa xác định"} · {h.userName} ·{" "}
              {new Date(h.changedAt).toLocaleString("vi-VN")}
            </p>
          ))}
        </details>
      )}
    </div>
  );
}
