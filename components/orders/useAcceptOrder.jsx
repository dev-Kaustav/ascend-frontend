"use client";

import { useEffect, useRef, useState } from "react";
import { apiEndpoints, apiFetch } from "@/lib/api";
import { formatCurrency } from "@/lib/format";

// Accepting an order, for every screen that has an Accept button. Stock is checked first
// (GET /orders/:id/fulfilment): an order that can be supplied in full is accepted straight away;
// a short one asks before supplying only what is in stock, in whole packs. The rest of a short line
// is not supplied and the invoice bills only what is. The server allocates again under locks, so
// stock taken in between shows up on the accepted order, never as a double allocation.
//
// const { acceptOrder, acceptDialog } = useAcceptOrder();
// acceptOrder(order) resolves true once accepted, false if the office kept it pending.
// Render {acceptDialog} once on the screen.

const accept = (orderId, allowPartial) =>
  apiFetch(apiEndpoints.orders.updateStatus(orderId), {
    method: "PATCH",
    body: JSON.stringify({ status: "READY_TO_SHIP", allow_partial: allowPartial }),
  });

export default function useAcceptOrder() {
  const [asking, setAsking] = useState(null); // { order, preview, resolve }
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function acceptOrder(order) {
    const preview = await apiFetch(apiEndpoints.orders.fulfilment(order.id));
    if (preview.complete) {
      try {
        await accept(order.id, false);
        return true;
      } catch (err) {
        // Stock was taken since the preview: show what is left instead of a bare refusal.
        if (err?.status !== 409) throw err;
        return ask(order, await apiFetch(apiEndpoints.orders.fulfilment(order.id)));
      }
    }
    return ask(order, preview);
  }

  function ask(order, preview) {
    setError("");
    return new Promise((resolve) => setAsking({ order, preview, resolve }));
  }

  function close(result) {
    asking?.resolve(result);
    setAsking(null);
  }

  async function confirm() {
    setSaving(true);
    setError("");
    try {
      await accept(asking.order.id, true);
      close(true);
    } catch (err) {
      setError(err?.payload?.detail || err?.message || "Couldn't accept the order.");
    } finally {
      setSaving(false);
    }
  }

  const acceptDialog = asking ? (
    <ShortSupplyDialog preview={asking.preview} saving={saving} error={error} onConfirm={confirm} onClose={() => close(false)} />
  ) : null;

  return { acceptOrder, acceptDialog };
}

// "5 ladi" for 30 pieces of a 6-piece ladi; pieces when the SKU has no pack.
function packs(pieces, line) {
  const size = line.units_per_pack > 1 ? line.units_per_pack : 1;
  return size > 1 ? `${pieces / size} ${line.pack_type || "pack"}` : `${pieces} pc`;
}

function ShortSupplyDialog({ preview, saving, error, onConfirm, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const short = preview.lines.filter((line) => line.can_supply < line.ordered);
  const nothing = preview.nothing_in_stock;

  return (
    <dialog
      ref={ref}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      aria-labelledby="short-supply-title"
      className="w-[min(32rem,calc(100vw-2rem))] rounded-xl p-0 text-ink backdrop:bg-black/40"
    >
      <div className="space-y-4 p-5">
        <div>
          <h2 id="short-supply-title" className="text-lg font-semibold">
            {nothing ? "Nothing on this order is in stock" : "Only part of this order is in stock"}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {nothing
              ? "Receive stock first, or cancel the order."
              : "Accepting supplies what is in stock now. The rest is not supplied, and the invoice bills only what goes out."}
          </p>
        </div>
        <ul className="divide-y divide-line rounded-lg border border-line">
          {short.map((line) => (
            <li key={line.order_item_id} className="flex items-baseline justify-between gap-3 px-3 py-2.5 text-sm">
              <span className="min-w-0 truncate">{line.sku_name}</span>
              <span className="shrink-0 tabular-nums">
                {line.can_supply ? (
                  <><span className="font-medium">{packs(line.can_supply, line)}</span><span className="text-muted"> of {packs(line.ordered, line)}</span></>
                ) : (
                  <span className="text-[#b42318]">None of {packs(line.ordered, line)}</span>
                )}
              </span>
            </li>
          ))}
        </ul>
        {!nothing ? (
          <dl className="flex items-baseline justify-between text-sm">
            <dt className="text-muted">New bill total</dt>
            <dd className="tabular-nums">
              <span className="font-semibold">{formatCurrency(preview.supplied_total)}</span>
              <span className="text-muted"> instead of {formatCurrency(preview.order_total)}</span>
            </dd>
          </dl>
        ) : null}
        {error ? <p role="alert" className="text-sm text-[#c4242a]">{error}</p> : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} disabled={saving} className="min-h-[44px] cursor-pointer rounded-md border border-control bg-white px-4 text-sm font-medium hover:bg-raised lg:min-h-9">
            {nothing ? "Close" : "Keep it pending"}
          </button>
          {!nothing ? (
            <button type="button" onClick={onConfirm} disabled={saving} className="min-h-[44px] cursor-pointer rounded-md bg-ink px-4 text-sm font-semibold text-white hover:bg-black disabled:opacity-60 lg:min-h-9">
              {saving ? "Accepting…" : "Accept available items"}
            </button>
          ) : null}
        </div>
      </div>
    </dialog>
  );
}
