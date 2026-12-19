import test from "node:test";
import assert from "node:assert/strict";
import { demoInvoices } from "../js/demo.mjs";

test("the example invoices belong to a made-up studio with an example mailbox and a placeholder IBAN", () => {
  const d = demoInvoices();
  assert.equal(d.invoices.length, 2);
  assert.match(d.settings.seller.email, /@example\.com$/);
  assert.match(d.settings.seller.iban, /^NL00 BANK /);
  for (const i of d.invoices) assert.ok(Array.isArray(i.regels) && i.regels.length > 0 && /^[\w-]{1,64}$/.test(i.id));
});
