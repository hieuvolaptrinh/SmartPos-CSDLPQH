"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Branch } from "@/service/branch.service";
import {
  supplierService as service,
  type Supplier,
  type SupplierReport,
  type Amounts,
} from "@/service/supplier.service";
import { SupplierForm, failure, selectClass, useSuppliers } from "./supplier-controls";

function Pager({ page, total, go }: { page: number; total: number; go: (p: number) => void }) {
  return total > 20 || page > 1 ? (
    <div className="flex items-center justify-end gap-3 text-sm">
      <Button size="sm" variant="outline" disabled={page === 1} onClick={() => go(page - 1)}>
        Trước
      </Button>
      {page} / {Math.max(1, Math.ceil(total / 20))}
      <Button size="sm" variant="outline" disabled={page * 20 >= total} onClick={() => go(page + 1)}>
        Sau
      </Button>
    </div>
  ) : null;
}

export function SupplierTab({
  branches,
  ownBranch,
  report,
}: {
  branches?: Branch[];
  ownBranch: string;
  report?: boolean;
}) {
  const [branch, setBranch] = useState(branches ? "" : ownBranch);
  return (
    <div className="min-w-0 space-y-4">
      {branches && (
        <label className="flex flex-wrap items-center gap-2 text-sm">
          Phạm vi
          <select className={selectClass} value={branch} onChange={(e) => setBranch(e.target.value)}>
            <option value="">Toàn hệ thống</option>
            {branches.map((b) => (
              <option key={b._id} value={b._id}>
                {b.branchName}
              </option>
            ))}
          </select>
        </label>
      )}
      {report ? <Report key={branch} branch={branch} /> : <Directory key={branch} branch={branch} />}
    </div>
  );
}

const tableStyle = "w-full text-left text-sm [&_td]:p-3 [&_th]:p-3 [&_tr]:border-b [&_thead]:bg-muted/60";

function Directory({ branch }: { branch: string }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<Supplier | "new">();
  const { result, refresh } = useSuppliers(branch, search, status, page);
  const [busy, setBusy] = useState(false);
  async function toggle(row: Supplier) {
    const label = row.available ? "Ngừng dùng" : "Khôi phục";
    if (!window.confirm(label + " " + row.name + (branch ? " tại chi nhánh này?" : " trên toàn hệ thống?")))
      return;
    setBusy(true);
    try {
      await service.status(row._id, branch, !row.available);
      setPage(1);
      refresh();
    } catch (e) {
      failure(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Input
          className="max-w-sm"
          aria-label="Tìm kiếm"
          placeholder="Tên, mã, điện thoại…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <select
          aria-label="Trạng thái"
          className={selectClass}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Mọi trạng thái</option>
          <option value="active">Đang dùng</option>
          <option value="inactive">Ngừng dùng</option>
        </select>
        <Button onClick={() => setForm("new")}>+ Thêm nhà cung cấp</Button>
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <table className={tableStyle}>
          <thead>
            <tr>
              <th>Nhà cung cấp</th>
              <th>Liên hệ</th>
              <th>Ghi chú</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {result?.rows.map((row) => (
              <tr key={row._id}>
                <td className="min-w-40">
                  <strong>{row.name}</strong>
                  <br />
                  {row.code}
                </td>
                <td>
                  {row.phone || "—"}
                  <br />
                  {row.address}
                </td>
                <td className="max-w-xs break-words">{row.note}</td>
                <td>
                  {row.available ? "Đang dùng" : row.active ? "Ngừng tại chi nhánh" : "Ngừng toàn hệ thống"}
                </td>
                <td>
                  <div className="flex gap-2">
                    {row.canEdit && (
                      <Button size="sm" variant="outline" onClick={() => setForm(row)}>
                        Sửa
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy || (!!branch && !row.active)}
                      onClick={() => toggle(row)}
                    >
                      {row.available ? "Ngừng dùng" : "Khôi phục"}
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!result?.rows.length && (
          <p className="p-6 text-center text-muted-foreground">
            {result ? "Không có nhà cung cấp phù hợp" : "Đang tải…"}
          </p>
        )}
      </div>
      <Pager page={page} total={result?.total || 0} go={setPage} />
      {form && (
        <SupplierForm
          item={form === "new" ? undefined : form}
          close={() => setForm(undefined)}
          saved={() => {
            setPage(1);
            refresh();
          }}
        />
      )}
    </div>
  );
}

const money = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
const columns = [
  ["ordered", "Tiền đặt trong kỳ"],
  ["received", "Thực nhập trong kỳ"],
  ["waiting", "Đang chờ nhận hiện tại"],
] as const;
function Cells({ row }: { row: Amounts }) {
  return columns.map(([key]) => (
    <td key={key} className="text-right tabular-nums">
      {money.format(row[key])}
    </td>
  ));
}

function Report({ branch }: { branch: string }) {
  const [period, setPeriod] = useState("month");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [id, setId] = useState("");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<SupplierReport>();
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    const timer = setTimeout(async () => {
      setError("");
      setResult(undefined);
      if (period === "custom" && (!start || !end || start > end)) {
        setError("Chọn khoảng ngày hợp lệ");
        return;
      }
      try {
        const res = await service.report({
          branchId: branch,
          period,
          supplierId: id,
          detail: String(!!id),
          page: String(page),
          ...(period === "custom" ? { startDate: start, endDate: end } : {}),
        });
        if (current) setResult(res.data);
      } catch (e) {
        if (current) setError(e instanceof Error ? e.message : "Không tải được báo cáo");
      }
    }, 0);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [branch, period, start, end, id, page]);
  const rows =
    result?.rows.filter((row) => id || row.name.toLowerCase().includes(search.trim().toLowerCase())) || [];
  const total = rows.reduce(
    (sum, r) => ({
      ordered: sum.ordered + r.ordered,
      received: sum.received + r.received,
      waiting: sum.waiting + r.waiting,
    }),
    { ordered: 0, received: 0, waiting: 0 },
  );
  const header = (
    <tr>
      <th>{id ? "Phiếu · ngày lập" : "Nhà cung cấp"}</th>
      {columns.map(([key, label]) => (
        <th className="text-right" key={key}>
          {label}
        </th>
      ))}
    </tr>
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select
          className={selectClass}
          aria-label="Kỳ báo cáo"
          value={period}
          onChange={(e) => {
            setPeriod(e.target.value);
            setPage(1);
          }}
        >
          <option value="today">Hôm nay</option>
          <option value="week">Tuần này</option>
          <option value="month">Tháng này</option>
          <option value="last_month">Tháng trước</option>
          <option value="year">Năm nay</option>
          <option value="">Tất cả thời gian</option>
          <option value="custom">Tùy chọn</option>
        </select>
        {period === "custom" && (
          <>
            <Input
              className="w-auto"
              aria-label="Từ ngày"
              type="date"
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
                setPage(1);
              }}
            />
            <Input
              className="w-auto"
              aria-label="Đến ngày"
              type="date"
              value={end}
              onChange={(e) => {
                setEnd(e.target.value);
                setPage(1);
              }}
            />
          </>
        )}
        {id ? (
          <>
            <Button
              variant="outline"
              onClick={() => {
                setId("");
                setPage(1);
              }}
            >
              ← Danh sách
            </Button>
            <strong>{rows[0]?.name}</strong>
          </>
        ) : (
          <Input
            className="max-w-xs"
            aria-label="Lọc nhà cung cấp"
            placeholder="Lọc theo mã hoặc tên"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        Kỳ báo cáo áp dụng cho ngày đặt và ngày nhận. Giá trị đang chờ gồm mọi phiếu còn mở, kể cả từ kỳ
        trước.
      </p>
      {error || !result ? (
        <p role="status">{error || "Đang tải…"}</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {columns.map(([key, label]) => (
              <div key={key} className="rounded-xl border p-4">
                <p className="text-sm text-muted-foreground">{label}</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">{money.format(total[key])}</p>
              </div>
            ))}
          </div>
          <div className="overflow-auto rounded-lg border">
            <table className={tableStyle + " min-w-[660px]"}>
              <thead>{header}</thead>
              <tbody>
                {id
                  ? result.details.map((r) => (
                      <tr key={r.code}>
                        <td>
                          {r.code} ·{" "}
                          {new Date(r.createdAt).toLocaleDateString("vi-VN", {
                            timeZone: "Asia/Ho_Chi_Minh",
                          })}
                        </td>
                        <Cells row={r} />
                      </tr>
                    ))
                  : rows.map((r) => (
                      <tr key={r.id}>
                        <td>
                          <button
                            className="text-left font-medium text-primary underline underline-offset-4"
                            onClick={() => setId(r.id)}
                          >
                            {r.name}
                          </button>
                        </td>
                        <Cells row={r} />
                      </tr>
                    ))}
              </tbody>
            </table>
            {!rows.length && <p className="p-6 text-center">Không có dữ liệu phù hợp</p>}
          </div>
          {id && <Pager page={page} total={result.count} go={setPage} />}
        </>
      )}
    </div>
  );
}
