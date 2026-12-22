// Invoices page language, theme, form and preview (split from app.mjs).
import { EENHEDEN, BTW_TARIEVEN, SECTIES, FONTS, DEFAULT_TYPO, computeTotals, fmtEUR, validate } from "./calc.mjs";
import { setPref } from "/shared/js/suite-prefs.mjs";
import { renderSheet } from "./render.mjs";
import { html, fresh } from "/shared/js/view.mjs";
import { setLang } from "./i18n.mjs";
import { $, $$, current, getPath, lang, renderAll, state, tr } from "./app-state.mjs";
import { scheduleSave, setStatus } from "./app-save.mjs";

// ---------- Taal & thema ----------

export function applyLanguage() {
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
export function applyTheme() {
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

export function cycleTheme() {
  state.settings.theme = state.settings.theme === 'light' ? 'dark' : 'light';
  scheduleSave();
  setPref('theme', state.settings.theme);
  applyTheme();
}

export function setLanguage(l) {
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

export function renderForm() {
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
    <div class=${`ui-cols ui-cols--tight ui-cols--pairs ${inv.kor ? "ui-cols--4" : "ui-cols--5"}`}>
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

export function renderLines() {
  const inv = current();
  const t_ = computeTotals(inv);
  fresh(inv.regels.length
    ? inv.regels.map((r, i) => lineView(r, i, inv, t_.regels[i].bedrag))
    : html`<p class="muted small">${tr('ui.geenRegels')}</p>`, $('#lines'));
}

export function updateLineAmounts() {
  const t_ = computeTotals(current());
  $$('.line', $('#lines')).forEach((el, i) => {
    const b = $('[data-bedrag]', el);
    if (b && t_.regels[i]) b.textContent = fmtEUR(t_.regels[i].bedrag, lang());
  });
}

// Typografie: per sectie lettertype, grootte en dikte. Geldt voor deze factuur.
export function renderTypoGrid() {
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

export function renderPreview() {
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

export function updateErrors() {
  const fouten = validate(current(), lang());
  const box = $('#errors');
  box.hidden = fouten.length === 0;
  fresh(fouten.length
    ? html`<strong>${tr('ui.errTitel')}</strong><ul>${fouten.map((f) => html`<li>${f}</li>`)}</ul>`
    : '', box);
  return fouten;
}
