// Invoices page state and start (split from app.mjs).
import { dummyInvoice } from "./calc.mjs";
import * as store from "./store.mjs";
import { ask } from "/shared/js/dialog.mjs";
import { toast, initFeedback } from "/shared/js/feedback.mjs";
import { getPref } from "/shared/js/suite-prefs.mjs";
import { html, fresh, sty } from "/shared/js/view.mjs";
import { startLoad } from "/shared/js/loader.mjs";
import { showPageError } from "/shared/js/data-states.mjs";
import { t, setLang } from "./i18n.mjs";
import { applyLanguage, applyTheme, renderForm, renderPreview, renderTypoGrid, watchPreview } from "./app-form.mjs";
import { persist, renderLogoPreview, setStatus } from "./app-save.mjs";
import { bindEvents, fillSettingsForm, renderList, showTab } from "./app-list.mjs";

/** @param {string} sel @param {ParentNode} [root] @returns {any} */
export const $ = (sel, root = document) => root.querySelector(sel);
/** @param {string} sel @param {ParentNode} [root] @returns {any[]} */
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const MAX_LOGO_BYTES = 400 * 1024;

export const state = {
  invoices: [],
  currentId: null,
  settings: null,
  reloading: false,
};

export const current = () => state.invoices.find((i) => i.id === state.currentId);
export const lang = () => state.settings.lang;
export const tr = (key, vars) => t(lang(), key, vars);
export const allNumbers = (exceptId) => state.invoices.filter((i) => i.id !== exceptId).map((i) => i.nummer);

// ---------- Pad-helpers voor geneste velden (bv. "naar.naam") ----------

export function getPath(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}
export function setPath(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  const target = keys.reduce((o, k) => (o[k] ??= {}), obj);
  target[last] = value;
}

// ---------- Init ----------

// Profiles: one set of invoices and settings per profile (data/invoices.json is "main"; the rest sit in data/profiles/<name>/).
const goProfile = (name) => { const u = new URL(location.href); u.searchParams.set('profile', name); location.href = u.href; };
async function drawProfiles() {
  const pick = /** @type {HTMLSelectElement} */ (document.getElementById('profile-pick'));
  try { const names = await store.profiles(); fresh(html`${names.map((n) => html`<option value=${n} ?selected=${n === store.profile}>${n}</option>`)}`, pick); } catch { /* the picker stays empty */ }
  pick.addEventListener('change', () => goProfile(pick.value));
  document.getElementById('profile-new')?.addEventListener('click', async () => {
    const name = await ask({ title: t('ui.profileNew'), input: { label: t('ui.naam'), value: '', placeholder: 'jane-doe' } });
    if (!name) return;
    const [made, why] = await store.createProfile(String(name));
    if (made) goProfile(made); else toast(why, { tone: 'warn' });
  });
}

export async function init() {
  initFeedback();
  let data;
  const load = startLoad({ label: 'Invoices' }); load.step('Reading invoices and settings', 0, 1, 'Server: reading your saved data');
  try { data = await store.load(); load.done(); }
  catch (err) {
    load.fail('the server is not reachable'); showPageError(err, { message: 'Kan de gegevens niet laden / Could not load the invoices' });
    setLang(getPref('lang'));   // no settings yet: the suite's language
    fresh(html`<p class="ui-card" ${sty("padding:16px")}>${t("ui.serverDown1")} <strong>Start Invoices.cmd</strong> ${t("ui.serverDown2")}</p>`, $('main'));
    return;
  }
  // a damaged data file: say so and stop, so nothing is written over it
  if (data.corrupt) {
    setLang(getPref('lang'));
    fresh(html`<p class="ui-card" ${sty("padding:16px")} role="alert">${t("ui.beschadigd")}</p>`, $('main'));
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
  watchPreview();
  fillSettingsForm();
  showTab(location.hash.replace('#', '') || 'builder', { updateHash: false });
  renderAll();
  setStatus(tr('ui.geladen'));
}

export function renderAll() {
  renderForm();
  renderPreview();
  renderList();
  renderLogoPreview();
}
