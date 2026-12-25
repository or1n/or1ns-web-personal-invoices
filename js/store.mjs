// Storage on this PC through the local server (data/invoices.json). The rest of the app only uses these functions.
// Every write sends the `saved` stamp it last read; if another tab saved in between, the server answers 409.
import { DEFAULT_SETTINGS } from './calc.mjs';
import { fitsKeepalive } from '/shared/js/saver.mjs';

const HEADERS = { 'content-type': 'application/json', 'x-invoices-app': '1' };
let saved = null;
/** The profile this page works on: ?profile=<name> in the address, the server's default when there is none ("main" if you have data, else the example profile jane-doe). */
export const profile = new URLSearchParams(location.search).get('profile') || await fetch('/api/profiles').then((r) => r.json()).then((j) => j.default || 'main').catch(() => 'main');
const q = '?profile=' + encodeURIComponent(profile);

export async function profiles() {
  const r = await fetch('/api/profiles');
  if (!r.ok) throw new Error('Server answered ' + r.status);
  return (await r.json()).profiles;
}
/** Makes an empty profile; returns [name, ''] or [null, reason]. */
export async function createProfile(name) {
  const r = await fetch('/api/profiles', { method: 'POST', headers: HEADERS, body: JSON.stringify({ name }) });
  const d = await r.json().catch(() => ({}));
  return r.ok ? [d.name, ''] : [null, d.error || 'Could not make the profile'];
}

export async function load() {
  const r = await fetch('/api/state' + q);
  if (!r.ok) throw new Error(`Server answered ${r.status}`);
  const d = await r.json();
  saved = d.saved;
  return { invoices: d.invoices, settings: { ...structuredClone(DEFAULT_SETTINGS), ...d.settings }, first: !d.saved, corrupt: !!d.corrupt };
}

/** One request; returns 'ok', 'conflict' (changed in another tab) or 'error'. The page's saver runs them one at a time,
 *  and the stamp is read when the request is made, so a queued save uses the stamp of the one before it. */
export async function save(data, { keepalive = false } = {}) {
  try {
    const body = JSON.stringify({ ...data, base: saved });
    const r = await fetch('/api/state' + q, { method: 'POST', headers: HEADERS, keepalive: keepalive && fitsKeepalive(body), body });
    if (r.status === 409) return 'conflict';
    if (!r.ok) return 'error';
    saved = (await r.json()).saved;
    return 'ok';
  } catch {
    return 'error';
  }
}

/** Whether these data are small enough to be sent while the page closes. */
export const fitsOnLeave = (data) => fitsKeepalive(JSON.stringify({ ...data, base: saved }));

