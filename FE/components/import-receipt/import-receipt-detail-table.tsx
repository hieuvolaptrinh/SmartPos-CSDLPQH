import * as React from "react";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/utils/format.utils";
import { ProductBarcode } from "@/components/common/product-barcode";
import { ImportReceiptItem, ImportReceipt } from "@/service/import-receipt.service";

interface ImportReceiptDetailTableProps {
  products: ImportReceiptItem[];
  totalAmount: number;
}

export function ImportReceiptDetailTable({ products, totalAmount }: ImportReceiptDetailTableProps) {
  const [page, setPage] = React.useState(1);
  const pageSize = 10;
  const totalItems = products.length;
  const totalPages = Math.ceil(totalItems / pageSize);

  const paginatedProducts = React.useMemo(() => {
    const start = (page - 1) * pageSize;
    return products.slice(start, start + pageSize);
  }, [products, page]);

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-muted">
          <tr>
            <th className="p-3 text-left font-medium min-w-[140px]">Mã vạch</th>
            <th className="p-3 text-left font-medium">Tên sản phẩm</th>
            <th className="p-3 text-right font-medium">Đặt</th>
            <th className="p-3 text-right font-medium">Đã nhận</th>
            <th className="p-3 text-right font-medium">Còn thiếu</th>
            <th className="p-3 text-right font-medium">Giá đặt</th>
            <th className="p-3 text-right font-medium">Thành tiền</th>
          </tr>
        </thead>
        <tbody>
          {paginatedProducts.map((p, index) => (
            <tr key={index} className="border-b last:border-0 hover:bg-muted/50">
              <td className="p-3 py-4">
                <div className="max-w-[120px]">
                  <ProductBarcode
                    value={p.barcode}
                    width={1}
                    height={30}
                    fontSize={11}
                    displayValue={true}
                    margin={0}
                    background="transparent"
                  />
                </div>
              </td>
              <td className="p-3 py-4 align-middle">{p.productName}</td>
              <td className="p-3 py-4 text-right align-middle">{p.quantity}</td>
              <td className="p-3 text-right">{p.receivedQuantity}</td>
              <td className="p-3 text-right">{p.remainingQuantity}</td>
              <td className="p-3 py-4 text-right align-middle">
                {formatCurrency(p.importPrice)}
              </td>
              <td className="p-3 py-4 text-right font-medium align-middle">
                {formatCurrency(p.subtotal)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="bg-muted/20">
          {totalPages > 1 && (
            <tr>
              <td colSpan={7} className="p-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">
                    Hiển thị {((page - 1) * pageSize) + 1} - {Math.min(page * pageSize, totalItems)} trong {totalItems} sản phẩm
                  </span>
                  <div className="flex gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 w-7 p-0"
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page === 1}
                    >
                      &lt;
                    </Button>
                    <div className="flex items-center justify-center min-w-[30px]">
                      {page} / {totalPages}
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 w-7 p-0"
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      disabled={page === totalPages}
                    >
                      &gt;
                    </Button>
                  </div>
                </div>
              </td>
            </tr>
          )}
        </tfoot>
      </table>
      <div className="bg-muted/50 p-3 flex justify-end items-center gap-4 border-t">
        <span className="font-medium">Giá trị đặt</span>
        <span className="text-lg font-bold text-primary">
          {formatCurrency(totalAmount)}
        </span>
      </div>
    </div>
  );
}


function actorName(actor: ImportReceipt["closedBy"]) {
  return typeof actor === "string" ? actor : actor?.name || actor?.userName || "—";
}

export function BatchHistory({ receipt }: { receipt: ImportReceipt }) {
  return (
    <section className="space-y-3">
      {receipt.closedShort && (
        <div className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          <strong>Đã chốt thiếu</strong> · {actorName(receipt.closedBy)} · {receipt.closedAt && new Date(receipt.closedAt).toLocaleString("vi-VN")}
          <p>{receipt.closeShortReason}</p>
        </div>
      )}
      <div className="flex justify-between gap-2 font-semibold">
        <span>Lịch sử giao hàng ({receipt.receivingBatches.length})</span>
        <span>Thực nhập {formatCurrency(receipt.receivedAmount)}</span>
      </div>
      {receipt.receivingBatches.map(batch => (
        <details className="rounded-lg border p-3 text-sm" key={batch.batchCode}>
          <summary className="cursor-pointer">
            <strong>{batch.batchCode}</strong> · {new Date(batch.receivedAt).toLocaleString("vi-VN")} · {actorName(batch.receivedBy)} · {batch.items.length} dòng · <b>{formatCurrency(batch.batchTotalAmount)}</b>
          </summary>
          {batch.items.map(item => <div key={item.lineIndex} className="mt-2 border-t pt-2">
            <div className="flex flex-wrap justify-between gap-2">
              <span>{item.lineIndex + 1}. {item.productName}</span>
              <span>{item.quantity} × {formatCurrency(item.importPrice)} = {formatCurrency(item.subtotal)}</span>
            </div>
            {item.rejectedQuantity > 0 && <p className="text-amber-700">Từ chối {item.rejectedQuantity} {item.rejectReason && "· " + item.rejectReason}</p>}
          </div>)}
          {batch.note && <p className="mt-2 text-muted-foreground">{batch.note}</p>}
        </details>
      ))}
    </section>
  );
}
