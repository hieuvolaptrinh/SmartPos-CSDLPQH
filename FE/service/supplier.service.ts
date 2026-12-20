import { apiGet, apiPatch, apiPost } from "./api.service";
import type { ImportReceipt } from "./import-receipt.service";

export type Profile = { name: string; phone: string; address: string; note: string };
export type Supplier = Profile & {
  _id: string;
  code: string;
  active: boolean;
  available: boolean;
  canEdit: boolean;
};
export type Choice = { id: string; name: string };
export type Amounts = { ordered: number; received: number; waiting: number };
export type SupplierReport = {
  rows: (Amounts & { id: string; name: string })[];
  details: (Amounts & { code: string; createdAt: string })[];
  count: number;
};

export const supplierService = {
  list: (branchId: string, search: string, status = "", page = 1) =>
    apiGet<{ rows: Supplier[]; total: number }>(
      "/supplier?" + new URLSearchParams({ branchId, search, status, page: String(page) }),
    ),
  get: (id: string, branchId: string) =>
    apiGet<Supplier>("/supplier/" + id + "?branchId=" + encodeURIComponent(branchId)),
  save: (profile: Profile, id?: string) =>
    id ? apiPatch<Supplier>("/supplier/" + id, profile) : apiPost<Supplier>("/supplier", profile),
  status: (id: string, branchId: string, active: boolean) =>
    apiPatch("/supplier/" + id + (branchId ? "/branches/" + branchId : "") + "/status", { active }),
  assign: (receipt: ImportReceipt, supplierId: string) =>
    apiPatch<ImportReceipt>("/import-receipt/" + receipt._id + "/supplier", {
      supplierId: supplierId || null,
      revision: receipt.revision,
    }),
  report: (params: Record<string, string>) =>
    apiGet<SupplierReport>("/import-receipt/supplier-stats?" + new URLSearchParams(params)),
};
