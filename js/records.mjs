// Copies and imports of invoices (pure, no DOM, tested).
import { DEFAULT_SETTINGS, invoiceNumber, isDate, newInvoice, newRegel, todayISO } from './calc.mjs';

export const LOGO_TYPES = /^image\/(png|jpeg|webp|svg\+xml)$/;
const ID = /^[\w-]{1,64}$/;   // the server drops any other id
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const text = (v) => (v == null ? '' : String(v));
const texts = (base, v) => Object.fromEntries(Object.entries({ ...base, ...obj(v) }).map(([k, x]) => [k, text(x)]));

export function duplicateInvoice(inv, bestaand, datum = todayISO()) {
  const copy = structuredClone(inv);
  return Object.assign(copy, {
    id: crypto.randomUUID(),
    datum,
    nummer: invoiceNumber(datum, bestaand),
    status: 'concept',
    betaaldOp: '',
    verrekend: { bedrag: 0, omschrijving: '' },   // what was settled belongs to the old invoice only
    regels: copy.regels.map((r) => ({ ...r, id: crypto.randomUUID() })),
    updatedAt: new Date().toISOString(),
  });
}

/** Sets the status of an invoice; "betaald" records the paid date (today unless one is there), any other status clears it. */
export function setStatus(inv, status, today = todayISO()) {
  inv.status = status;
  inv.betaaldOp = status === 'betaald' ? (isDate(inv.betaaldOp) ? inv.betaaldOp : today) : '';
  return inv;
}

// An imported invoice laid over an empty one, so every part the page reads exists.
function normalise(raw, settings, ids, numbers) {
  const base = newInvoice({ settings });
  const datum = isDate(raw.datum) ? raw.datum : '';
  const fresh = (id) => {
    const out = typeof id === 'string' && ID.test(id) && !ids.has(id) ? id : crypto.randomUUID();
    ids.add(out);
    return out;
  };
  const lineIds = new Set();
  const nummer = text(raw.nummer) || invoiceNumber(datum || base.datum, numbers);
  numbers.push(nummer);
  return {
    ...base,
    ...raw,
    id: fresh(raw.id),
    nummer,
    datum,
    status: ['concept', 'verstuurd', 'betaald'].includes(raw.status) ? raw.status : 'concept',
    van: texts(base.van, raw.van),
    naar: texts(base.naar, raw.naar),
    korting: { ...base.korting, ...obj(raw.korting) },
    verrekend: { ...base.verrekend, ...obj(raw.verrekend) },
    typografie: { ...base.typografie, ...obj(raw.typografie) },
    regels: raw.regels.filter((r) => r && typeof r === 'object').slice(0, 500).map((r) => {
      const line = { ...newRegel(), ...r, omschrijving: text(r.omschrijving) };
      line.id = typeof line.id === 'string' && ID.test(line.id) && !lineIds.has(line.id) ? line.id : crypto.randomUUID();
      lineIds.add(line.id);
      return line;
    }),
  };
}

/** Reads a backup: a list of invoices, one invoice, or { invoices, settings }. Returns ready invoices and settings (or null). */
export function readBackup(data, existingIds = [], settings = DEFAULT_SETTINGS, existingNumbers = []) {
  const list = Array.isArray(data) ? data : Array.isArray(data?.invoices) ? data.invoices : [data];
  const ids = new Set(existingIds);
  const numbers = [...existingNumbers];
  const invoices = list.filter((i) => i && Array.isArray(i.regels)).map((i) => normalise(i, settings, ids, numbers));
  const s = obj(data?.settings);
  return { invoices, settings: Object.keys(s).length ? { ...s, seller: texts(settings.seller, s.seller) } : null };
}
