// Storage on this PC through the local server (data/invoices.json). The rest of the app only uses these functions.
// Every write sends the `saved` stamp it last read; if another tab saved in between, the server answers 409.
import { DEFAULT_SETTINGS } from './calc.mjs';

const HEADERS = { 'content-type': 'application/json', 'x-invoices-app': '1' };
let saved = null;

export async function load() {
  const r = await fetch('/api/state');
  if (!r.ok) throw new Error(`Server answered ${r.status}`);
  const d = await r.json();
  saved = d.saved;
  return { invoices: d.invoices, settings: { ...structuredClone(DEFAULT_SETTINGS), ...d.settings }, first: !d.saved };
}

/** Saves; returns 'ok', 'conflict' (changed in another tab) or 'error'. */
export async function save(data, { keepalive = false } = {}) {
  try {
    const body = JSON.stringify({ ...data, base: saved });
    // browsers allow keepalive (a save that outlives the tab) only for bodies up to 64 KB
    const r = await fetch('/api/state', { method: 'POST', headers: HEADERS, keepalive: keepalive && body.length < 60000, body });
    if (r.status === 409) return 'conflict';
    if (!r.ok) return 'error';
    saved = (await r.json()).saved;
    return 'ok';
  } catch {
    return 'error';
  }
}
