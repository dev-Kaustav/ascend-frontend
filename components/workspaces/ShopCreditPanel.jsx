"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiEndpoints } from "@/lib/api";
import { queryPath } from "@/lib/query";
import { formatCurrency, formatDate } from "@/lib/format";
import DataTable from "@/components/tables/DataTable";
import { billNumber } from "@/lib/orderStatus";

// Shop credit: cash a shop paid beyond its bill after a short supply, held until its next bill is
// accepted and spends it. Every figure is the server's (metrics.shop_credit). It is the shop's
// advance, not a GST credit note: the invoice only ever billed what was supplied.

const MOBILE = "!rounded-lg !shadow-none [&_dt]:!text-muted [&_dt]:!normal-case [&_dt]:!tracking-normal";

export default function ShopCreditPanel() {
  const { data, error, isPending, refetch } = useQuery({ queryKey: queryPath(apiEndpoints.admin.shopCredit) });

  const shopColumns = useMemo(() => [
    { header: "Shop", accessorKey: "retailer_name", meta: { mobilePrimary: true }, cell: ({ row }) => (
      <Link href={`/app/retailers/${row.original.retailer_id}`} className="text-ink hover:underline">{row.original.retailer_name || "—"}</Link>
    ) },
    { header: "Credit", accessorKey: "balance", meta: { type: "number" }, cell: ({ row }) => <span className="font-medium">{formatCurrency(row.original.balance)}</span> },
  ], []);

  const movementColumns = useMemo(() => [
    { header: "Date", accessorKey: "created_at", cell: ({ row }) => formatDate(row.original.created_at) },
    { header: "Shop", accessorKey: "retailer_name", meta: { mobilePrimary: true }, cell: ({ row }) => row.original.retailer_name || "—" },
    { header: "Bill", accessorKey: "invoice_number", cell: ({ row }) => (
      <Link href={`/app/orders/${row.original.order_id}`} className="hover:underline">{billNumber(row.original.invoice_number)}</Link>
    ) },
    { header: "What happened", accessorKey: "note", cell: ({ row }) => <span className="text-muted">{row.original.note || "—"}</span> },
    { header: "Credit in", accessorKey: "in", meta: { type: "number" }, cell: ({ row }) => (row.original.amount > 0 ? formatCurrency(row.original.amount) : "—") },
    { header: "Credit used", accessorKey: "out", meta: { type: "number" }, cell: ({ row }) => (row.original.amount < 0 ? formatCurrency(-row.original.amount) : "—") },
  ], []);

  if (error) {
    return (
      <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
        Couldn&rsquo;t load shop credit. <button type="button" onClick={() => refetch()} className="font-semibold underline">Retry</button>
      </p>
    );
  }

  const shops = data?.shops || [];
  const movements = data?.movements || [];
  return (
    <div className="space-y-5 tabular-nums">
      <section className="rounded-lg border border-line bg-white px-4 py-3">
        <p className="text-sm text-muted">Held for shops</p>
        <p className="mt-1 text-2xl font-semibold text-ink">{isPending ? "—" : formatCurrency(data.total)}</p>
        <p className="mt-1 text-sm text-muted">
          Paid beyond a bill after a short supply. It pays toward the shop&rsquo;s next bill when that order is accepted.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-ink">Shops with credit</h2>
        <DataTable mobileCardClassName={MOBILE} columns={shopColumns} data={shops} emptyLabel={isPending ? "Loading…" : "No shop holds credit right now."} />
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-ink">Movements</h2>
        <DataTable mobileCardClassName={MOBILE} columns={movementColumns} data={movements} emptyLabel={isPending ? "Loading…" : "No shop has paid beyond a bill yet."} />
      </section>
    </div>
  );
}
