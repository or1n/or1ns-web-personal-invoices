// Pure rekenlogica, validatie en factuurmodel. Geen DOM, dus testbaar met `node --test`.

import { t as translate } from './i18n.mjs';

export const EENHEDEN = ['uur', 'stuk', 'dag', 'project', 'maand'];
export const BTW_TARIEVEN = [0, 9, 21];

// Alle gegevens zijn placeholders. Persoonlijke gegevens staan alleen in de browser.
export const DEFAULT_SELLER = {
  naam: 'COMPANY NAME',
  adres: 'Company address 123',
  postcode_plaats: '1234 AB CITY',
  kvk: '00000000',
  email: 'email@company.com',
  iban: 'NL00 BANK 0000 0000 00',
  tnv: 'COMPANY NAME',
};

// Typografie per sectie. size in pt, weight als CSS-waarde.
export const FONTS = {
  Inter: "'Inter', Arial, sans-serif",
  Roboto: "'Roboto', Arial, sans-serif",
  Lato: "'Lato', Arial, sans-serif",
  'Playfair Display': "'Playfair Display', Georgia, serif",
  Arial: 'Arial, Helvetica, sans-serif',
  Georgia: 'Georgia, serif',
  Verdana: 'Verdana, sans-serif',
  'Courier New': "'Courier New', monospace",
};

export const SECTIES = ['titel', 'partijen', 'project', 'tabel', 'totalen', 'betaling', 'voet'];

export const DEFAULT_TYPO = {
  titel:    { font: 'Inter', size: 24,  weight: 300 },
  partijen: { font: 'Inter', size: 10,  weight: 400 },
  project:  { font: 'Inter', size: 11,  weight: 600 },
  tabel:    { font: 'Inter', size: 9.5, weight: 400 },
  totalen:  { font: 'Inter', size: 9.5, weight: 400 },
  betaling: { font: 'Inter', size: 9.5, weight: 400 },
  voet:     { font: 'Inter', size: 8,   weight: 400 },
};

export const DEFAULT_SETTINGS = {
  seller: { ...DEFAULT_SELLER },
  kor: true,              // kleineondernemersregeling: geen btw op factuur
  betaaltermijn: 14,
  standaardTarief: 70,
  lang: 'nl',             // nl | en: geldt voor interface én factuur
  theme: 'system',        // system | light | dark
  logo: null,             // data-URL van eigen logo (alleen in deze browser)
  typografie: structuredClone(DEFAULT_TYPO),
};

// Half a cent rounds away from zero; toPrecision removes binary noise first (1.005 is stored as 1.00499999999999989).
export const round2 = (n) => {
  const v = Number(n) || 0;
  return (Math.sign(v) * Math.round(Number((Math.abs(v) * 100).toPrecision(15)))) / 100 || 0;
};

// ---------- Datum & nummer ----------

export const todayISO = (d = new Date()) => {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
};

export const isDate = (iso) => /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(new Date(iso + 'T12:00:00').getTime());

export const addDays = (iso, days) => {
  if (!isDate(iso)) return '';
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + Number(days || 0));
  return Number.isNaN(d.getTime()) ? '' : todayISO(d);
};

// Factuurnummer JJJJ-Qn-MM-DD, bv. 2026-Q4-11-15. Bestaat het al, dan -2, -3, ...
export function invoiceNumber(datumISO, bestaand = []) {
  if (!isDate(datumISO)) return '';
  const [y, m, d] = datumISO.split('-');
  const q = Math.floor((Number(m) - 1) / 3) + 1;
  const base = `${y}-Q${q}-${m}-${d}`;
  if (!bestaand.includes(base)) return base;
  let i = 2;
  while (bestaand.includes(`${base}-${i}`)) i++;
  return `${base}-${i}`;
}

/** The number after a date change: only a draft with a complete date is renumbered; sent and paid invoices keep theirs. */
export const numberForDate = (inv, bestaand = []) =>
  inv.status === 'concept' && isDate(inv.datum) ? invoiceNumber(inv.datum, bestaand) : inv.nummer;

// ---------- Opmaak (locale volgt de factuurtaal) ----------

const LOCALE = { nl: 'nl-NL', en: 'en-GB' };
const fmtCache = {};
const formatter = (lang, opts) => {
  const key = lang + JSON.stringify(opts);
  return (fmtCache[key] ??= new Intl.NumberFormat(LOCALE[lang] || 'nl-NL', opts));
};

export const fmtEUR = (n, lang = 'nl') =>
  formatter(lang, { style: 'currency', currency: 'EUR' }).format(round2(n));
export const fmtNum = (n, lang = 'nl') =>
  formatter(lang, { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(Number(n) || 0);
export const fmtDate = (iso, lang = 'nl') =>
  isDate(iso) ? new Intl.DateTimeFormat(LOCALE[lang] || 'nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })
    .format(new Date(iso + 'T12:00:00')) : '';

// ---------- Berekeningen ----------

export function lineAmount(regel) {
  return round2((Number(regel.aantal) || 0) * (Number(regel.tarief) || 0));
}

export function computeTotals(inv) {
  const regels = inv.regels.map((r) => ({ ...r, bedrag: lineAmount(r) }));
  const subtotaal = round2(regels.reduce((s, r) => s + r.bedrag, 0));

  const k = inv.korting || {};
  let korting = k.type === 'percent'
    ? round2((subtotaal * (Number(k.waarde) || 0)) / 100)
    : round2(Number(k.waarde) || 0);
  korting = Math.min(Math.max(korting, 0), subtotaal);

  const netto = round2(subtotaal - korting);

  // VAT per rate over the printed base. The discount is shared over the rates in cents; the rounding remainder goes to
  // the largest group, so the bases always add up to the net amount.
  const groepen = {};
  let btwTotaal = 0;
  if (!inv.kor) {
    for (const r of regels) {
      const tarief = Number(r.btw ?? 21);
      groepen[tarief] ??= { tarief, grondslag: 0, bedrag: 0 };
      groepen[tarief].grondslag = round2(groepen[tarief].grondslag + r.bedrag);
    }
    const lijst = Object.values(groepen);
    const kortingCent = Math.round(korting * 100);
    const delen = lijst.map((g) => (subtotaal > 0 ? Math.round((kortingCent * g.grondslag) / subtotaal) : 0));
    const rest = kortingCent - delen.reduce((s, d) => s + d, 0);
    if (rest) delen[lijst.reduce((best, g, i) => (g.grondslag > lijst[best].grondslag ? i : best), 0)] += rest;
    lijst.forEach((g, i) => {
      g.grondslag = round2(g.grondslag - delen[i] / 100);
      g.bedrag = round2((g.grondslag * g.tarief) / 100);
      btwTotaal = round2(btwTotaal + g.bedrag);
    });
  }

  const totaal = round2(netto + btwTotaal);
  // Reeds verrekend (vooruitbetaald of al verrekend): geen korting, gaat van het factuurtotaal af, na btw.
  const verrekend = Math.min(Math.max(round2(Number(inv.verrekend?.bedrag) || 0), 0), totaal);

  return {
    regels,
    subtotaal,
    korting,
    netto,
    btwGroepen: Object.values(groepen).sort((a, b) => a.tarief - b.tarief),
    btwTotaal,
    totaal,
    verrekend,
    teBetalen: round2(totaal - verrekend),
  };
}

// ---------- Validatie ----------
// Geeft vertaalde foutmeldingen. Lege lijst = factuur mag geëxporteerd worden.

export function validate(inv, lang = 'nl') {
  const tr = (key, vars) => translate(lang, key, vars);
  const fouten = [];
  if (!inv.nummer) fouten.push(tr('err.nummer'));
  if (!isDate(inv.datum)) fouten.push(tr('err.datum'));
  if (!inv.naar?.naam?.trim()) fouten.push(tr('err.klant'));
  if (!inv.van?.naam?.trim() || inv.van.naam === DEFAULT_SELLER.naam) fouten.push(tr('err.verkoper'));
  if (!inv.van?.iban?.trim() || inv.van.iban === DEFAULT_SELLER.iban) fouten.push(tr('err.iban'));
  if (!inv.regels?.length) fouten.push(tr('err.geenRegels'));
  inv.regels?.forEach((r, i) => {
    if (!r.omschrijving?.trim()) fouten.push(tr('err.omschr', { n: i + 1 }));
    if (!r.datum) fouten.push(tr('err.dienstdatum', { n: i + 1 }));
    if (!(Number(r.aantal) > 0)) fouten.push(tr('err.aantal', { n: i + 1 }));
    if (!(Number(r.tarief) >= 0)) fouten.push(tr('err.tarief', { n: i + 1 }));
  });
  if (inv.korting?.type === 'percent' && (Number(inv.korting.waarde) < 0 || Number(inv.korting.waarde) > 100)) {
    fouten.push(tr('err.korting'));
  }
  return fouten;
}

// ---------- Factuur-model ----------

export const newRegel = (defaults = {}) => ({
  id: crypto.randomUUID(),
  omschrijving: '',
  toelichting: '',
  datum: '',          // datum van de dienst
  aantal: 1,
  eenheid: 'uur',
  tarief: 0,
  btw: 21,
  ...defaults,
});

export function newInvoice({ settings = DEFAULT_SETTINGS, datum = todayISO(), bestaand = [] } = {}) {
  return {
    id: crypto.randomUUID(),
    nummer: invoiceNumber(datum, bestaand),
    datum,
    betaaltermijn: settings.betaaltermijn,
    kor: settings.kor,
    status: 'concept',           // concept | verstuurd | betaald
    van: { ...settings.seller },
    naar: { naam: '', tav: '', adres: '', postcode_plaats: '', kvk: '', email: '' },
    project: '',
    regels: [newRegel({ tarief: settings.standaardTarief, datum })],
    korting: { type: 'bedrag', waarde: 0, omschrijving: '' },
    verrekend: { bedrag: 0, omschrijving: '' },
    opmerking: '',
    typografie: structuredClone(settings.typografie || DEFAULT_TYPO),
    updatedAt: new Date().toISOString(),
  };
}

// Voorbeeldfactuur met dummy-gegevens, alleen voor demo en testen.
export function dummyInvoice(opts = {}) {
  const inv = newInvoice(opts);
  const d = inv.datum;
  Object.assign(inv, {
    project: 'Sample project',
    naar: {
      naam: 'CLIENT COMPANY',
      tav: 'Jane Doe',
      adres: 'Client street 45',
      postcode_plaats: '5678 CD CLIENT CITY',
      kvk: '11111111',
      email: 'client@example.com',
    },
    opmerking: 'Thank you for your business.',
    regels: [
      newRegel({ omschrijving: 'Service A', toelichting: 'Short description of the delivered service', datum: d, aantal: 8, eenheid: 'uur', tarief: 70 }),
      newRegel({ omschrijving: 'Service B', toelichting: '', datum: d, aantal: 1, eenheid: 'project', tarief: 250 }),
      newRegel({ omschrijving: 'Materials', toelichting: 'Reimbursed costs', datum: d, aantal: 3, eenheid: 'stuk', tarief: 15, btw: 9 }),
    ],
    korting: { type: 'percent', waarde: 5, omschrijving: 'Client discount' },
  });
  return inv;
}
