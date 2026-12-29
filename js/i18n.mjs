// Vertalingen voor interface én factuur, op de gedeelde i18n-module (shared/js/i18n.mjs). De teksten staan in i18n-strings.mjs.
// Eén taal per app (nl | en) voor de pagina; t(lang, key, vars) geeft een factuurtekst in de taal van de factuur.
import { createI18n } from '../../../../shared/js/i18n.mjs';
import { STRINGS } from './i18n-strings.mjs';

const core = createI18n({ lang: 'nl', dicts: STRINGS, fallback: 'nl' });
let current = 'nl';

export const setLang = (lang) => { current = STRINGS[lang] ? lang : 'nl'; };
export const getLang = () => current;
export const i18n = core;

// t('key', vars) of t(lang, 'key', vars). Ontbrekende sleutel geeft de sleutel terug.
export function t(...args) {
  let lang = current, key, vars;
  if (STRINGS[args[0]]) [lang, key, vars] = args;
  else [key, vars] = args;
  core.setLang(lang);
  return core.t(key, vars);
}
