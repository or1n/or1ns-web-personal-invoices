// Invoices page list, settings, tabs and events (split from app.mjs).
import { DEFAULT_TYPO, computeTotals, fmtEUR, fmtDate, newInvoice, numberForDate } from "./calc.mjs";
import { initTabs, selectTab } from "/shared/js/ui.mjs";
import { bindLeave } from "/shared/js/saver.mjs";
import { html, fresh } from "/shared/js/view.mjs";
import { setStatus } from "./records.mjs";
import { $, $$, allNumbers, current, getPath, lang, renderAll, setPath, state, tr } from "./app-state.mjs";
import { applyTheme, renderForm, renderLines, renderPreview } from "./app-form.mjs";
import { changed, downloadJson, duplicateCurrent, exportPdf, fillDummy, flushOnLeave, atRisk, importJson, lineAction, newBlank, readLogo, regenerateNumber, renderLogoPreview, saveNow, scheduleSave, useSettings, yesNo } from "./app-save.mjs";

// ---------- Lijst ----------

export function renderList() {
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
        <select data-status-id=${i.id} aria-label=${i.nummer ?? ''} class="select select--auto">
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

export function fillSettingsForm() {
  $$('#settings-form [data-set]').forEach((el) => {
    const v = getPath(state.settings, el.dataset.set);
    if (el.type === 'checkbox') el.checked = !!v;
    else el.value = v ?? '';
  });
}

// ---------- Tabs ----------

export function showTab(name, { updateHash = true } = {}) {
  const tab = ['builder', 'lijst', 'instellingen'].includes(name) ? name : 'builder';
  selectTab($('#tabs'), tab);
  $$('[role="tabpanel"]').forEach((p) => { p.hidden = p.id !== `panel-${tab}`; });
  $('#btn-pdf').style.display = tab === 'builder' ? '' : 'none';
  if (updateHash) history.replaceState(null, '', `#${tab}`);
  // the other tab may have changed the same invoice
  if (tab === 'lijst') renderList();
  if (tab === 'builder' && state.currentId) { renderForm(); renderPreview(); }
}

// ---------- Events ----------

export function bindEvents() {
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
      if (el.dataset.path === 'status') setStatus(inv, v);
      else setPath(inv, el.dataset.path, v);
      if (el.dataset.path === 'datum') {
        inv.nummer = numberForDate(inv, allNumbers(inv.id));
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
      case 'use-settings': return useSettings();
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
    setStatus(state.invoices.find((i) => i.id === id), /** @type {any} */ (e.target).value);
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
  });

  // Sneltoetsen
  document.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (!mod) return;
    if (e.key.toLowerCase() === 's') { e.preventDefault(); saveNow(); }
    if (e.key.toLowerCase() === 'p' && !e.shiftKey) { e.preventDefault(); exportPdf(); }
  });

  window.addEventListener('hashchange', () => showTab(location.hash.replace('#', ''), { updateHash: false }));
  bindLeave({ leave: flushOnLeave, risk: atRisk, target: window });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (state.settings.theme === 'system') applyTheme();
  });
}
