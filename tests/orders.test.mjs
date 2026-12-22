import assert from "node:assert/strict";
import { test } from "node:test";
import { getLineTaxAmount } from "../lib/orders.js";

test("order preview extracts GST from the discounted inclusive amount", () => {
  assert.equal(getLineTaxAmount(
    { quantity: 6, discount: 15 },
    { mrp: 60, sgst_percent: 2.5, cgst_percent: 2.5 }
  ), 12.86);
  assert.equal(getLineTaxAmount(
    { quantity: 1, discount: 0 },
    { mrp: 100, igst_percent: 18 }
  ), 15.25);
  assert.equal(getLineTaxAmount(
    { quantity: 1, discount: 0 },
    { mrp: 100 }
  ), 0);
});
