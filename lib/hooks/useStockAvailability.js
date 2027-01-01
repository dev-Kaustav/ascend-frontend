"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiEndpoints, apiFetch } from "@/lib/api";

const EMPTY = {};
// A salesman can sit in a shop for a while; other bookings and acceptances move the figure.
const REFRESH_MS = 60_000;

/**
 * Available to promise per SKU at one warehouse, for the order form: allocatable stock less what
 * other pending orders ask for (GET /orders/availability).
 *
 * Deliberately `apiFetch`, never `apiFetchCached`: a stock figure is only worth showing if
 * it is the one the allocator would honour right now, and the 5-minute lookups cache would
 * hand back a number old enough to be wrong. Refetches whenever the warehouse or the set of
 * SKUs changes, every minute while the page is visible, and when the page becomes visible again
 * (a phone coming back from the lock screen or another app).
 *
 * Advisory only: nothing is held at booking. Acceptance allocates under FOR UPDATE and supplies
 * what is in stock then, so the form never blocks a submit on this number — a stale client-side
 * block would refuse a sale that stock arriving later could have filled.
 */
export default function useStockAvailability(warehouseId, skuIds) {
  const [fetched, setFetched] = useState(EMPTY);
  // Serialised so the effect keys off the contents, not the array identity.
  const skuKey = skuIds.join(",");
  // Only the newest request may land: an older response arriving late (a slow network, or a
  // warehouse switched twice quickly) must not overwrite a newer figure.
  const latest = useRef(0);

  // Returns the fresh figures, or null when they could not be fetched.
  const refreshAvailability = useCallback(async () => {
    const ids = skuKey.split(",").filter(Boolean);
    if (!warehouseId || !ids.length) return null;
    const request = ++latest.current;
    try {
      const response = await apiFetch(apiEndpoints.orders.availability(warehouseId, ids));
      const available = response?.available || EMPTY;
      if (request === latest.current) setFetched(available);
      return available;
    } catch {
      // A missing hint must never block order entry; the server still enforces stock.
      if (request === latest.current) setFetched(EMPTY);
      return null;
    }
  }, [warehouseId, skuKey]);

  useEffect(() => {
    async function load() {
      await refreshAvailability();
    }
    load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") refreshAvailability();
    }, REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshAvailability();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      // A response still in flight for the previous warehouse/SKUs must not land.
      latest.current += 1;
    };
  }, [refreshAvailability]);

  // Derived, not stored, so clearing the warehouse blanks the figures on the same render
  // rather than leaving the previous warehouse's stock on screen.
  const available = useMemo(
    () => (warehouseId && skuKey ? fetched : EMPTY),
    [warehouseId, skuKey, fetched]
  );

  return { available, refreshAvailability };
}
