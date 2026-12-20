// Invoices page saving, actions, PDF, backup and logo (split from app.mjs).
import { dummyInvoice, invoiceNumber, newInvoice, newRegel, todayISO } from "./calc.mjs";
import * as store from "./store.mjs";
import { ask } from "/shared/js/dialog.mjs";
import { toast } from "/shared/js/feedback.mjs";
import { html, fresh } from "/shared/js/view.mjs";
import { $, MAX_LOGO_BYTES, allNumbers, current, lang, renderAll, state, tr } from "./app-state.mjs";
import { renderLines, renderPreview, updateErrors, updateLineAmounts } from "./app-form.mjs";
import { showTab } from "./app-list.mjs";

// ---------- Wijzigingen & opslag ----------

export function changed({ rerenderLines = false } = {}) {
  current().updatedAt = new Date().toISOString();
  if (rerenderLines) renderLines(); else updateLineAmounts();
  renderPreview();
  updateErrors();
  scheduleSave();
}

export function scheduleSave() {
  setStatus(tr('ui.opslaan'));
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(saveNow, 300);
}

// One save path for invoices and settings. A 409 means another tab saved first: reload instead of overwriting.
export async function persist({ keepalive = false } = {}) {
  clearTimeout(state.saveTimer);
  state.saveTimer = null;
  const r = await store.save({ invoices: state.invoices, settings: state.settings }, { keepalive });
  if (r === 'conflict') {
    toast(lang() === 'en' ? 'Changed in another tab; reloading.' : 'Gewijzigd in een ander tabblad; opnieuw laden.', { tone: 'warn' });
    setTimeout(() => location.reload(), 1200);
  }
  if (r === 'error') toast(tr('ui.opslagMislukt'), { tone: 'bad' });
  return r === 'ok';
}

export async function saveNow() {
  const ok = await persist();
  const tijd = new Date().toLocaleTimeString(lang() === 'en' ? 'en-GB' : 'nl-NL', { hour: '2-digit', minute: '2-digit' });
  setStatus(ok ? tr('ui.opgeslagenOm', { tijd }) : tr('ui.opslagMislukt'));
}

export function setStatus(text) {
  $('#save-status').textContent = text;
}

// ---------- Acties ----------

export function newBlank() {
  const inv = newInvoice({ settings: state.settings, bestaand: allNumbers() });
  state.invoices.push(inv);
  state.currentId = inv.id;
  showTab('builder');
  renderAll();
  scheduleSave();
}

export function fillDummy() {
  const inv = current();
  const voorbeeld = dummyInvoice({ settings: state.settings, bestaand: allNumbers(inv.id) });
  Object.assign(inv, { ...voorbeeld, id: inv.id, nummer: invoiceNumber(voorbeeld.datum, allNumbers(inv.id)) });
  renderAll();
  scheduleSave();
}

export function duplicateCurrent() {
  const datum = todayISO();
  const kopie = structuredClone(current());
  Object.assign(kopie, {
    id: crypto.randomUUID(),
    datum,
    nummer: invoiceNumber(datum, allNumbers()),
    status: 'concept',
    updatedAt: new Date().toISOString(),
  });
  kopie.regels = kopie.regels.map((r) => ({ ...r, id: crypto.randomUUID() }));
  state.invoices.push(kopie);
  state.currentId = kopie.id;
  renderAll();
  scheduleSave();
}

export function regenerateNumber() {
  const inv = current();
  inv.nummer = invoiceNumber(inv.datum, allNumbers(inv.id));
  $('#f-nummer').value = inv.nummer;
  changed();
}

export const yesNo = (text, okKey = 'ui.verwijderen') => ask({ title: text, ok: tr(okKey), cancel: lang() === 'en' ? 'Cancel' : 'Annuleren', tone: 'danger' });

export async function lineAction(action, idx) {
  const r = current().regels;
  if (action === 'line-del') {
    if (r.length === 1 && !(await yesNo(tr('ui.bevestigLaatste')))) return;
    r.splice(idx, 1);
  }
  if (action === 'line-dup') r.splice(idx + 1, 0, { ...structuredClone(r[idx]), id: crypto.randomUUID() });
  if (action === 'line-up' && idx > 0) [r[idx - 1], r[idx]] = [r[idx], r[idx - 1]];
  if (action === 'line-down' && idx < r.length - 1) [r[idx + 1], r[idx]] = [r[idx], r[idx + 1]];
  if (action === 'line-add') r.push(newRegel({ tarief: state.settings.standaardTarief, datum: current().datum }));
  changed({ rerenderLines: true });
}

// ---------- PDF, JSON-backup, logo ----------

export function exportPdf() {
  const inv = current();
  const fouten = updateErrors();
  if (fouten.length) {
    $('#errors').scrollIntoView({ behavior: 'smooth', block: 'center' });
    setStatus(tr('ui.vulAan'));
    return;
  }
  renderPreview();
  // Chrome gebruikt de documenttitel als standaard bestandsnaam voor de PDF.
  const vorigeTitel = document.title;
  document.title = inv.nummer;
  const klaar = () => {
    document.title = vorigeTitel;
    window.removeEventListener('afterprint', klaar);
  };
  window.addEventListener('afterprint', klaar);
  window.print();
}

export function downloadJson() {
  const blob = new Blob([JSON.stringify(state.invoices, null, 2)], { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob),
    download: `invoices-backup-${todayISO()}.json`,
  });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function importJson(file) {
  try {
    const data = JSON.parse(await file.text());
    const lijst = (Array.isArray(data) ? data : [data]).filter((i) => i && Array.isArray(i.regels));
    if (!lijst.length) throw new Error(tr('ui.geenFacturen'));
    const bestaandeIds = new Set(state.invoices.map((i) => i.id));
    for (const inv of lijst) {
      if (!inv.id || bestaandeIds.has(inv.id)) inv.id = crypto.randomUUID();
      state.invoices.push(inv);
    }
    state.currentId = lijst[0].id;
    renderAll();
    saveNow();
    setStatus(tr('ui.geimporteerd', { n: lijst.length }));
  } catch (err) {
    setStatus(tr('ui.importMislukt', { fout: err.message }));
  }
}

export function readLogo(file) {
  if (!file.type.startsWith('image/')) return;
  if (file.size > MAX_LOGO_BYTES) {
    setStatus(lang() === 'en' ? 'Logo is larger than 400 KB' : 'Logo is groter dan 400 KB');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    state.settings.logo = reader.result;
    scheduleSave();
    renderLogoPreview();
    renderPreview();
    setStatus(tr('ui.opgeslagen'));
  };
  reader.readAsDataURL(file);
}

export function renderLogoPreview() {
  const el = $('#logo-preview');
  if (!el) return;
  fresh(state.settings.logo
    ? html`<img src=${state.settings.logo} alt="">`
    : html`<span class="muted small">${tr('doc.logoPlaceholder')}</span>`, el);
}
