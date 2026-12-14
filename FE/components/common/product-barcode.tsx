"use client";

import type { ComponentProps } from "react";
import Barcode from "react-barcode";

type ProductBarcodeProps = Omit<ComponentProps<typeof Barcode>, "value" | "format"> & {
  value?: string | null;
};

export function ProductBarcode({ value, ...options }: ProductBarcodeProps) {
  if (!value?.trim()) return <span className="text-xs text-muted-foreground">—</span>;

  // Keep the original SKU visible when it contains characters outside printable ASCII.
  if (/[^ -~]/.test(value)) {
    return <span className="break-all font-mono text-xs">{value}</span>;
  }

  return <Barcode {...options} value={value} format="CODE128" />;
}
