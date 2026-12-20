// UI-laag: state, formulier, tabs, lijst, instellingen, thema, taal, export.
// Rekenen en validatie: calc.mjs. Opmaak document: render.mjs. Vertalingen: i18n.mjs. Opslag: store.mjs (server, map data).

import {
  EENHEDEN, BTW_TARIEVEN, SECTIES, FONTS, DEFAULT_TYPO, computeTotals, dummyInvoice, fmtEUR, fmtDate,
  invoiceNumber, newInvoice, newRegel, todayISO, validate, DEFAULT_SETTINGS,
} from './calc.mjs';
import * as store from './store.mjs';
import { ask } from '/shared/js/dialog.mjs';
import { toast, initFeedback } from '/shared/js/feedback.mjs';
import { initTabs, selectTab } from '/shared/js/ui.mjs';
import { getPref, setPref } from '/shared/js/suite-prefs.mjs';
import { renderSheet } from './render.mjs';
import { html, fresh, sty } from '/shared/js/view.mjs';
import { startLoad } from '/shared/js/loader.mjs';
import { t, setLang } from './i18n.mjs';

/** @param {string} sel @param {ParentNode} [root] @returns {any} */
const $ = (sel, root = document) => root.querySelector(sel);
/** @param {string} sel @param {ParentNode} [root] @returns {any[]} */
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const MAX_LOGO_BYTES = 400 * 1024;

const state = {
  invoices: [],
  currentId: null,
  settings: null,
  saveTimer: null,
};

const current = () => state.invoices.find((i) => i.id === state.currentId);
const lang = () => state.settings.lang;
const tr = (key, vars) => t(lang(), key, vars);
const allNumbers = (exceptId) => state.invoices.filter((i) => i.id !== exceptId).map((i) => i.nummer);


// ---------- Pad-helpers voor geneste velden (bv. "naar.naam") ----------

function getPath(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}
function setPath(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  const target = keys.reduce((o, k) => (o[k] ??= {}), obj);
  target[last] = value;
}

// ---------- Init ----------

// Profiles: one set of invoices and settings per profile (data/invoices.json is "main"; the rest sit in data/profiles/<name>/).
const goProfile = (name) => { const u = new URL(location.href); if (name === 'main') u.searchParams.delete('profile'); else u.searchParams.set('profile', name); location.href = u.href; };
async function drawProfiles() {
  const pick = /** @type {HTMLSelectElement} */ (document.getElementById('profile-pick'));
  try { const names = await store.profiles(); fresh(html`${names.map((n) => html`<option value=${n} ?selected=${n === store.profile}>${n}</option>`)}`, pick); } catch { /* the picker stays empty */ }
  pick.addEventListener('change', () => goProfile(pick.value));
  document.getElementById('profile-new')?.addEventListener('click', async () => {
    const name = await ask({ title: t('ui.profileNew'), input: { label: 'Naam / Name', value: '', placeholder: 'jane-doe' } });
    if (!name) return;
    const [made, why] = await store.createProfile(String(name));
    if (made) goProfile(made); else toast(why, { tone: 'warn' });
  });
}

async function init() {
  initFeedback();
  let data;
  const load = startLoad({ label: 'Invoices' }); load.step('Reading invoices and settings', 0, 1, 'Server: reading your saved data');
  try { data = await store.load(); load.done(); }
  catch {
    load.fail('the server is not reachable');
    fresh(html`<p class="ib-card" ${sty("padding:16px")}>De server is niet bereikbaar. Start <strong>Start Invoices.cmd</strong> en laad de pagina opnieuw. / The server cannot be reached: start <strong>Start Invoices.cmd</strong> and reload.</p>`, $('main'));
    return;
  }
  state.settings = data.settings;
  // language and theme are shared by every personal app (suite bar): the suite's choice wins over this app's old setting
  state.settings.lang = getPref('lang'); state.settings.theme = getPref('theme');
  setLang(state.settings.lang);
  drawProfiles();
  { const sub = document.getElementById('brand-sub'); if (sub) sub.textContent = state.settings.seller?.naam || ''; }
  addEventListener('suite:prefs', () => {
    if (state.settings.theme !== getPref('theme')) { state.settings.theme = getPref('theme'); applyTheme(); }
    if (lang() !== getPref('lang')) { state.settings.lang = getPref('lang'); applyLanguage(); renderAll(); renderTypoGrid(); }
  });
  state.invoices = data.invoices;
  if (!state.invoices.length) {
    state.invoices.push(dummyInvoice({ settings: state.settings }));
    await persist();
  }
  state.currentId = state.invoices[0].id;

  applyTheme();
  applyLanguage();
  bindEvents();
  fillSettingsForm();
  showTab(location.hash.replace('#', '') || 'builder', { updateHash: false });
  renderAll();
  setStatus(tr('ui.geladen'));
}

function renderAll() {
  renderForm();
  renderPreview();
  renderList();
  renderLogoPreview();
}

// ---------- Taal & thema ----------

function applyLanguage() {
  setLang(lang());
  document.documentElement.lang = lang();
  document.title = lang() === 'en' ? 'Invoices and Quotes' : 'Facturen en offertes';
  $$('[data-i18n]').forEach((el) => { (el.querySelector('.tab__txt') || el).textContent = tr(el.dataset.i18n); });   // a header tab keeps its icon
  $$('[data-i18n-ph]').forEach((el) => { el.placeholder = tr(el.dataset.i18nPh); });
  $$('[data-i18n-title]').forEach((el) => { el.title = tr(el.dataset.i18nTitle); });
  $$('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang())));
  renderThemeButton();
}

// The shared design sets colours through data-theme (dark or light); "system" follows the PC.
function applyTheme() {
  const th = state.settings.theme;
  const dark = th === 'dark' || (th !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  renderThemeButton();
}

function renderThemeButton() {
  if (!$('#btn-theme')) return;   // the theme button lives in the shared header
  const th = state.settings?.theme || 'system';
  const icon = { system: '◐', light: '☀', dark: '☾' }[th];
  $('#theme-icon').textContent = icon;
  $('#theme-label').textContent = tr(`ui.thema.${th}`);
  $('#btn-theme').title = `${tr('ui.thema')}: ${tr(`ui.thema.${th}`)}`;
}

function cycleTheme() {
  state.settings.theme = state.settings.theme === 'light' ? 'dark' : 'light';
  scheduleSave();
  setPref('theme', state.settings.theme);
  applyTheme();
}

function setLanguage(l) {
  if (l === lang()) return;
  state.settings.lang = l;
  setPref('lang', l);
  scheduleSave();
  applyLanguage();
  renderAll();
  renderTypoGrid();
  setStatus(tr('ui.opgeslagen'));
}

// ---------- Formulier ----------

function renderForm() {
  const inv = current();
  $$('#invoice-form [data-path]').forEach((el) => {
    const v = getPath(inv, el.dataset.path);
    if (el.type === 'checkbox') el.checked = !!v;
    else el.value = v ?? '';
  });
  renderLines();
  renderTypoGrid();
  updateErrors();
}

function lineView(r, i, inv, bedrag) {
  const eenheden = EENHEDEN.map((e) => html`<option value=${e} ?selected=${r.eenheid === e}>${e}</option>`);
  const btw = BTW_TARIEVEN.map((b) => html`<option value=${b} ?selected=${Number(r.btw) === b}>${b}%</option>`);
  return html`
  <div class="line" data-idx=${i}>
    <div class="l-top">
      <label><span>${tr('ui.omschrijving')}</span>
        <input class="input" data-lf="omschrijving" .value=${String(r.omschrijving ?? '')} maxlength="160">
      </label>
      <div class="l-acties">
        <button class="btn btn--sm btn--ghost" type="button" data-action="line-up" data-idx=${i} aria-label=${tr('ui.regelOmhoog')} ?disabled=${i === 0}>↑</button>
        <button class="btn btn--sm btn--ghost" type="button" data-action="line-down" data-idx=${i} aria-label=${tr('ui.regelOmlaag')} ?disabled=${i === inv.regels.length - 1}>↓</button>
        <button class="btn btn--sm btn--ghost" type="button" data-action="line-dup" data-idx=${i} aria-label=${tr('ui.regelDupliceer')}>⧉</button>
        <button class="btn btn--sm btn--ghost btn--danger" type="button" data-action="line-del" data-idx=${i} aria-label=${tr('ui.regelVerwijder')}>✕</button>
      </div>
    </div>
    <label><span>${tr('ui.toelichting')}</span>
      <input class="input" data-lf="toelichting" .value=${String(r.toelichting ?? '')} maxlength="240">
    </label>
    <div class=${`l-grid ${inv.kor ? '' : 'five'}`}>
      <label><span>${tr('ui.dienstdatum')}</span> <input class="input" type="date" data-lf="datum" .value=${String(r.datum ?? '')}></label>
      <label><span>${tr('doc.aantal')}</span> <input class="input" type="number" min="0" step="0.25" inputmode="decimal" data-lf="aantal" .value=${String(r.aantal ?? '')}></label>
      <label><span>${tr('ui.eenheid')}</span> <select class="select" data-lf="eenheid">${eenheden}</select></label>
      <label><span>${tr('ui.tarief')}</span> <input class="input" type="number" min="0" step="0.01" inputmode="decimal" data-lf="tarief" .value=${String(r.tarief ?? '')}></label>
      ${inv.kor ? '' : html`<label><span>${tr('ui.btw')}</span> <select class="select" data-lf="btw">${btw}</select></label>`}
    </div>
    <div class="l-foot">
      <span class="muted small">${tr('ui.bedrag')}</span>
      <span class="l-bedrag" data-bedrag>${fmtEUR(bedrag, lang())}</span>
    </div>
  </div>`;
}

function renderLines() {
  const inv = current();
  const t_ = computeTotals(inv);
  fresh(inv.regels.length
    ? inv.regels.map((r, i) => lineView(r, i, inv, t_.regels[i].bedrag))
    : html`<p class="muted small">${tr('ui.geenRegels')}</p>`, $('#lines'));
}

function updateLineAmounts() {
  const t_ = computeTotals(current());
  $$('.line', $('#lines')).forEach((el, i) => {
    const b = $('[data-bedrag]', el);
    if (b && t_.regels[i]) b.textContent = fmtEUR(t_.regels[i].bedrag, lang());
  });
}

// Typografie: per sectie lettertype, grootte en dikte. Geldt voor deze factuur.
function renderTypoGrid() {
  const inv = current();
  fresh(html`
    <div class="typo-row typo-head muted small">
      <span>${tr('ui.sectie')}</span><span>${tr('ui.lettertype')}</span><span>${tr('ui.grootte')}</span><span>${tr('ui.dikte')}</span>
    </div>${SECTIES.map((s) => {
      const v = { ...DEFAULT_TYPO[s], ...(inv.typografie?.[s] || {}) };
      return html`
    <div class="typo-row">
      <span class="typo-naam">${tr(`sec.${s}`)}</span>
      <select class="select" data-typo=${s} data-field="font" aria-label=${`${tr(`sec.${s}`)} ${tr('ui.lettertype')}`}>
        ${Object.keys(FONTS).map((f) => html`<option value=${f} ?selected=${v.font === f}>${f}</option>`)}
      </select>
      <input class="input" type="number" min="6" max="40" step="0.5" data-typo=${s} data-field="size" .value=${String(v.size)} aria-label=${`${tr(`sec.${s}`)} ${tr('ui.grootte')}`}>
      <select class="select" data-typo=${s} data-field="weight" aria-label=${`${tr(`sec.${s}`)} ${tr('ui.dikte')}`}>
        ${[300, 400, 500, 600, 700].map((w) => html`<option value=${w} ?selected=${Number(v.weight) === w}>${w}</option>`)}
      </select>
    </div>`;
    })}`, $('#typo-grid'));
}

// ---------- Preview & validatie ----------

function renderPreview() {
  fresh(renderSheet(current(), { lang: lang(), logo: state.settings.logo }), $('#sheet'));
  fitToA4();
}

// One A4, always: when the invoice is taller than a page, everything (text and spacing) is made smaller by the same
// factor, so the layout stays the same. Measured on a hidden copy at real A4 width, without the preview's zoom.
const MM = 96 / 25.4;
function fitToA4() {
  const doc = $('#sheet .doc');
  if (!doc) return 1;
  const probe = $('#sheet').cloneNode(true);
  Object.assign(probe.style, { position: 'absolute', left: '-10000px', top: '0', width: '210mm', maxWidth: 'none', zoom: '1', visibility: 'hidden' });
  document.body.append(probe);
  const d = probe.querySelector('.doc');
  d.style.minHeight = '0';
  const height = d.offsetHeight / MM;
  probe.remove();
  const f = height > 296 ? Math.max(0.55, Math.floor((296 / height) * 100) / 100) : 1;
  if (f < 1) Object.assign(doc.style, { zoom: String(f), width: `${210 / f}mm`, minHeight: `${296.5 / f}mm`, maxWidth: 'none' });
  const note = $('#fit-note');
  if (note) {
    note.hidden = f >= 1;
    note.textContent = lang() === 'en' ? `Made ${Math.round(f * 100)}% size to fit one A4` : `Verkleind tot ${Math.round(f * 100)}% om op één A4 te passen`;
  }
  return f;
}

function updateErrors() {
  const fouten = validate(current(), lang());
  const box = $('#errors');
  box.hidden = fouten.length === 0;
  fresh(fouten.length
    ? html`<strong>${tr('ui.errTitel')}</strong><ul>${fouten.map((f) => html`<li>${f}</li>`)}</ul>`
    : '', box);
  return fouten;
}

// ---------- Wijzigingen & opslag ----------

function changed({ rerenderLines = false } = {}) {
  current().updatedAt = new Date().toISOString();
  if (rerenderLines) renderLines(); else updateLineAmounts();
  renderPreview();
  updateErrors();
  scheduleSave();
}

function scheduleSave() {
  setStatus(tr('ui.opslaan'));
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(saveNow, 300);
}

// One save path for invoices and settings. A 409 means another tab saved first: reload instead of overwriting.
async function persist({ keepalive = false } = {}) {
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

async function saveNow() {
  const ok = await persist();
  const tijd = new Date().toLocaleTimeString(lang() === 'en' ? 'en-GB' : 'nl-NL', { hour: '2-digit', minute: '2-digit' });
  setStatus(ok ? tr('ui.opgeslagenOm', { tijd }) : tr('ui.opslagMislukt'));
}

function setStatus(text) {
  $('#save-status').textContent = text;
}

// ---------- Acties ----------

function newBlank() {
  const inv = newInvoice({ settings: state.settings, bestaand: allNumbers() });
  state.invoices.push(inv);
  state.currentId = inv.id;
  showTab('builder');
  renderAll();
  scheduleSave();
}

function fillDummy() {
  const inv = current();
  const voorbeeld = dummyInvoice({ settings: state.settings, bestaand: allNumbers(inv.id) });
  Object.assign(inv, { ...voorbeeld, id: inv.id, nummer: invoiceNumber(voorbeeld.datum, allNumbers(inv.id)) });
  renderAll();
  scheduleSave();
}

function duplicateCurrent() {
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

function regenerateNumber() {
  const inv = current();
  inv.nummer = invoiceNumber(inv.datum, allNumbers(inv.id));
  $('#f-nummer').value = inv.nummer;
  changed();
}

const yesNo = (text, okKey = 'ui.verwijderen') => ask({ title: text, ok: tr(okKey), cancel: lang() === 'en' ? 'Cancel' : 'Annuleren', tone: 'danger' });

async function lineAction(action, idx) {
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

function exportPdf() {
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

function downloadJson() {
  const blob = new Blob([JSON.stringify(state.invoices, null, 2)], { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob),
    download: `invoices-backup-${todayISO()}.json`,
  });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function importJson(file) {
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

function readLogo(file) {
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

function renderLogoPreview() {
  const el = $('#logo-preview');
  if (!el) return;
  fresh(state.settings.logo
    ? html`<img src=${state.settings.logo} alt="">`
    : html`<span class="muted small">${tr('doc.logoPlaceholder')}</span>`, el);
}

// ---------- Lijst ----------

function renderList() {
  const q = ($('#zoek')?.value || '').trim().toLowerCase();
  const rijen = [...state.invoices]
    .sort((a, b) => (b.datum || '').localeCompare(a.datum || ''))
    .filter((i) => !q || `${i.nummer} ${i.naar?.naam}`.toLowerCase().includes(q));

  $('#lijst-leeg').hidden = state.invoices.length > 0;
  fresh(rijen.length ? rijen.map((i) => {
    const t_ = computeTotals(i);
    return html`
    <tr>
      <td class="nowrap"><strong>${i.nummer}</strong></td>
      <td>${i.naar?.naam || html`<span class="muted">–</span>`}</td>
      <td class="nowrap">${fmtDate(i.datum, lang())}</td>
      <td class="r nowrap">${fmtEUR(t_.teBetalen, lang())}</td>
      <td>
        <select data-status-id=${i.id} aria-label=${i.nummer ?? ''} class="select status-select">
          ${['concept', 'verstuurd', 'betaald'].map((s) => html`<option value=${s} ?selected=${i.status === s}>${tr(`ui.status.${s}`)}</option>`)}
        </select>
      </td>
      <td class="r">
        <div class="acties-cell">
          <button class="btn btn--sm" type="button" data-open=${i.id}>${tr('ui.openen')}</button>
          <button class="btn btn--sm btn--ghost" type="button" data-dup=${i.id}>${tr('ui.dupliceer')}</button>
          <button class="btn btn--sm btn--ghost btn--danger" type="button" data-del=${i.id}>${tr('ui.verwijderen')}</button>
        </div>
      </td>
    </tr>`;
  }) : html`<tr><td colspan="6" class="muted">${tr('ui.geenResultaat')}</td></tr>`, $('#lijst-body'));
}

// ---------- Instellingen ----------

function fillSettingsForm() {
  $$('#settings-form [data-set]').forEach((el) => {
    const v = getPath(state.settings, el.dataset.set);
    if (el.type === 'checkbox') el.checked = !!v;
    else el.value = v ?? '';
  });
}

// ---------- Tabs ----------

function showTab(name, { updateHash = true } = {}) {
  const tab = ['builder', 'lijst', 'instellingen'].includes(name) ? name : 'builder';
  selectTab($('#tabs'), tab);
  $$('[role="tabpanel"]').forEach((p) => { p.hidden = p.id !== `panel-${tab}`; });
  $('#btn-pdf').style.display = tab === 'builder' ? '' : 'none';
  if (updateHash) history.replaceState(null, '', `#${tab}`);
}

// ---------- Events ----------

function bindEvents() {
  const form = $('#invoice-form');
  initTabs($('#tabs'), (view) => showTab(view)); // shared tabs: click, arrows, Home, End

  // Factuurvelden (data-path)
  form.addEventListener('input', (e) => {
    const el = e.target;
    if (el.dataset.path) {
      const inv = current();
      let v;
      if (el.type === 'checkbox') v = el.checked;
      else if (el.type === 'number') v = el.value === '' ? 0 : Number(el.value);
      else v = el.value;
      setPath(inv, el.dataset.path, v);
      if (el.dataset.path === 'datum') {
        inv.nummer = invoiceNumber(inv.datum, allNumbers(inv.id));
        $('#f-nummer').value = inv.nummer;
      }
      if (el.dataset.path === 'kor') renderLines();   // btw-kolom verandert
      changed();
    }
    // Regelvelden
    if (el.dataset.lf) {
      const idx = Number(el.closest('.line').dataset.idx);
      const r = current().regels[idx];
      const f = el.dataset.lf;
      r[f] = ['aantal', 'tarief', 'btw'].includes(f) ? Number(el.value || 0) : el.value;
      changed();
    }
    // Typografie
    if (el.dataset.typo) {
      const inv = current();
      inv.typografie ??= structuredClone(DEFAULT_TYPO);
      const s = (inv.typografie[el.dataset.typo] ??= { ...DEFAULT_TYPO[el.dataset.typo] });
      s[el.dataset.field] = el.dataset.field === 'font' ? el.value : Number(el.value);
      changed();
    }
  });

  // Knoppen (event delegation)
  document.addEventListener('click', (e) => {
    const b = /** @type {any} */ (e.target).closest('button');
    if (!b) return;

    if (b.dataset.lang) return setLanguage(b.dataset.lang);
    if (b.id === 'btn-theme') return cycleTheme();
    if (b.id === 'btn-pdf') return exportPdf();
    if (b.id === 'logo-wis') {
      state.settings.logo = null;
      scheduleSave();
      renderLogoPreview();
      renderPreview();
      return;
    }
    if (b.dataset.action?.startsWith('line-') && b.dataset.idx !== undefined) {
      return lineAction(b.dataset.action, Number(b.dataset.idx));
    }
    switch (b.dataset.action) {
      case 'new': return newBlank();
      case 'dummy': return fillDummy();
      case 'duplicate': return duplicateCurrent();
      case 'renumber': return regenerateNumber();
      case 'add-line': return lineAction('line-add');
      case 'export-json': return downloadJson();
    }

    // Lijst-acties
    if (b.dataset.open) {
      state.currentId = b.dataset.open;
      showTab('builder');
      renderAll();
    }
    if (b.dataset.dup) {
      state.currentId = b.dataset.dup;
      duplicateCurrent();
      showTab('builder');
    }
    if (b.dataset.del) {
      const inv = state.invoices.find((i) => i.id === b.dataset.del);
      if (inv) yesNo(tr('ui.bevestigVerwijder', { nummer: inv.nummer })).then((ok) => {
        if (!ok) return;
        state.invoices = state.invoices.filter((i) => i.id !== inv.id);
        if (!state.invoices.length) state.invoices.push(newInvoice({ settings: state.settings }));
        if (state.currentId === inv.id) state.currentId = state.invoices[0].id;
        renderAll();
        saveNow();
      });
    }
  });

  // Statuswijziging in de lijst
  $('#lijst-body').addEventListener('change', (e) => {
    const id = /** @type {any} */ (e.target).dataset.statusId;
    if (!id) return;
    state.invoices.find((i) => i.id === id).status = /** @type {any} */ (e.target).value;
    scheduleSave();
  });

  $('#zoek').addEventListener('input', renderList);

  $('#import-file').addEventListener('change', (e) => {
    const f = /** @type {any} */ (e.target).files?.[0];
    if (f) importJson(f);
    /** @type {any} */ (e.target).value = '';
  });

  $('#logo-file').addEventListener('change', (e) => {
    const f = /** @type {any} */ (e.target).files?.[0];
    if (f) readLogo(f);
    /** @type {any} */ (e.target).value = '';
  });

  // Instellingen
  $('#settings-form').addEventListener('input', (e) => {
    const el = e.target;
    if (!el.dataset.set) return;
    const v = el.type === 'checkbox' ? el.checked
      : el.type === 'number' ? Number(el.value || 0) : el.value;
    setPath(state.settings, el.dataset.set, v);
    scheduleSave();
    setStatus(tr('ui.opgeslagen'));
  });

  // Sneltoetsen
  document.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (!mod) return;
    if (e.key.toLowerCase() === 's') { e.preventDefault(); saveNow(); }
    if (e.key.toLowerCase() === 'p' && !e.shiftKey) { e.preventDefault(); exportPdf(); }
  });

  window.addEventListener('hashchange', () => showTab(location.hash.replace('#', ''), { updateHash: false }));
  // closing the tab within the save delay still saves (keepalive outlives the page)
  window.addEventListener('pagehide', () => { if (state.saveTimer) persist({ keepalive: true }); });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (state.settings.theme === 'system') applyTheme();
  });
}

init();
