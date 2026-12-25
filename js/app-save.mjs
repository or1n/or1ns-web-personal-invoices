// Invoices page saving, actions, PDF, backup and logo (split from app.mjs).
import { dummyInvoice, invoiceNumber, newInvoice, newRegel, todayISO } from "./calc.mjs";
import { LOGO_TYPES, duplicateInvoice, readBackup } from "./records.mjs";
import * as store from "./store.mjs";
import { ask } from "/shared/js/dialog.mjs";
import { toast } from "/shared/js/feedback.mjs";
import { createSaver } from "/shared/js/saver.mjs";
import { html, fresh } from "/shared/js/view.mjs";
import { $, MAX_LOGO_BYTES, allNumbers, current, lang, renderAll, state, tr } from "./app-state.mjs";
import { applyLanguage, renderForm, renderLines, renderPreview, updateErrors, updateLineAmounts } from "./app-form.mjs";
import { fillSettingsForm, showTab } from "./app-list.mjs";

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
  saver.touch();
}

// One save path for invoices and settings. A 409 means another tab saved first: reload instead of overwriting.
// A failed save is tried again, waiting longer each time.
const data = () => ({ invoices: state.invoices, settings: state.settings });
const saver = createSaver({
  delay: 300,
  retry: { first: 5000, max: 60000 },
  send: (opts) => store.save(data(), opts),
  onResult: (r, { fails }) => {
    if (r === 'conflict') {
      toast(lang() === 'en' ? 'Changed in another tab; reloading.' : 'Gewijzigd in een ander tabblad; opnieuw laden.', { tone: 'warn' });
      state.reloading = true;
      setTimeout(() => location.reload(), 1200);
    }
    if (r === 'error' && fails === 1) toast(tr('ui.opslagMislukt'), { tone: 'bad' });
    const tijd = new Date().toLocaleTimeString(lang() === 'en' ? 'en-GB' : 'nl-NL', { hour: '2-digit', minute: '2-digit' });
    setStatus(r === 'ok' ? tr('ui.opgeslagenOm', { tijd }) : tr('ui.opslagMislukt'));
  },
});
/** Saves now; resolves true when it worked. */
export const persist = async () => (await saver.save()) === 'ok';
export const saveNow = persist;

/** Closing the tab within the save delay still saves (keepalive outlives the page). */
export function flushOnLeave() { if (saver.waiting) saver.flush({ keepalive: true }); }

/** True while leaving now could lose changes: the browser then asks first. */
export const atRisk = () => !state.reloading && (saver.busy || saver.failed || (saver.waiting && !store.fitsOnLeave(data())));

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

// The sample is always a new invoice, so the open one is never overwritten.
export function fillDummy() {
  addInvoice(dummyInvoice({ settings: state.settings, bestaand: allNumbers() }));
}

export function duplicateCurrent() {
  addInvoice(duplicateInvoice(current(), allNumbers(), todayISO()));
}

function addInvoice(inv) {
  state.invoices.push(inv);
  state.currentId = inv.id;
  renderAll();
  scheduleSave();
}

// The From block is a copy taken when the invoice was made: this replaces it with today's settings.
export async function useSettings() {
  const inv = current();
  if (inv.status !== 'concept' && !(await yesNo(tr('ui.gebruikBevestig'), 'ui.gebruikGegevens'))) return;
  inv.van = { ...state.settings.seller };
  renderForm();
  changed();
}

export function regenerateNumber() {
  const inv = current();
  inv.nummer = invoiceNumber(inv.datum, allNumbers(inv.id));
  $('#f-nummer').value = inv.nummer;
  changed();
}

export const yesNo = (text, okKey = 'ui.verwijderen') => ask({ title: text, ok: tr(okKey), cancel: lang() === 'en' ? 'Cancel' : 'Annuleren', tone: 'danger' });

// The lines are drawn anew after an action: put the keyboard focus back where the user was.
function focusLine(action, idx) {
  const i = action === 'line-up' ? idx - 1 : action === 'line-down' || action === 'line-dup' || action === 'line-add' ? idx + 1 : idx;
  const card = $(`#lines .line[data-idx="${Math.max(0, Math.min(i, current().regels.length - 1))}"]`);
  if (!card) return;
  const button = action === 'line-add' ? null : card.querySelector(`[data-action="${action}"]:not([disabled])`);
  (button || card.querySelector('[data-lf="omschrijving"]'))?.focus();
}

export async function lineAction(action, idx) {
  const r = current().regels;
  if (action === 'line-del') {
    if (r.length === 1 && !(await yesNo(tr('ui.bevestigLaatste')))) return;
    r.splice(idx, 1);
  }
  if (action === 'line-dup') r.splice(idx + 1, 0, { ...structuredClone(r[idx]), id: crypto.randomUUID() });
  if (action === 'line-up' && idx > 0) [r[idx - 1], r[idx]] = [r[idx], r[idx - 1]];
  if (action === 'line-down' && idx < r.length - 1) [r[idx + 1], r[idx]] = [r[idx], r[idx + 1]];
  if (action === 'line-add') idx = r.length - 1;
  if (action === 'line-add') r.push(newRegel({ tarief: state.settings.standaardTarief, datum: current().datum }));
  changed({ rerenderLines: true });
  focusLine(action, idx);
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
  const backup = { v: 1, invoices: state.invoices, settings: state.settings };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob),
    download: `invoices-backup-${todayISO()}.json`,
  });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function importJson(file) {
  try {
    const backup = readBackup(JSON.parse(await file.text()), state.invoices.map((i) => i.id), state.settings, allNumbers());
    if (!backup.invoices.length) throw new Error(tr('ui.geenFacturen'));
    const herstel = backup.settings && await yesNo(tr('ui.herstelInstellingen'), 'ui.herstel');
    state.invoices.push(...backup.invoices);
    state.currentId = backup.invoices[0].id;
    if (herstel) {
      state.settings = { ...state.settings, ...backup.settings, lang: state.settings.lang, theme: state.settings.theme };
      fillSettingsForm();
      applyLanguage();
    }
    renderAll();
    await saveNow();
    setStatus(tr('ui.geimporteerd', { n: backup.invoices.length }));
  } catch (err) {
    setStatus(tr('ui.importMislukt', { fout: err.message }));
  }
}

export function readLogo(file) {
  if (!LOGO_TYPES.test(file.type)) return setStatus(tr('ui.logoType'));
  if (file.size > MAX_LOGO_BYTES) return setStatus(tr('ui.logoGroot'));
  const reader = new FileReader();
  reader.onload = () => {
    state.settings.logo = reader.result;
    scheduleSave();
    renderLogoPreview();
    renderPreview();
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
