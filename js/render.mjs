// Bouwt het A4-document. Dezelfde markup wordt in de preview getoond en geprint naar PDF.

import { html } from '/shared/js/view.mjs';
import { computeTotals, fmtEUR, fmtNum, fmtDate, addDays, FONTS, DEFAULT_TYPO } from './calc.mjs';
import { t } from './i18n.mjs';

// Typografie per sectie als inline stijl. Waarden komen uit een vaste lijst, dus veilig.
function typo(inv, sectie) {
  const s = { ...DEFAULT_TYPO[sectie], ...(inv.typografie?.[sectie] || {}) };
  const family = FONTS[s.font] || FONTS.Inter;
  return `font-family:${family};font-size:${Number(s.size) || 10}pt;font-weight:${Number(s.weight) || 400}`;
}

// a text with one leading <strong>…</strong> (the KOR note) drawn as real elements, the rest as text
function vet(s) {
  const m = /^<strong>(.*?)<\/strong>(.*)$/s.exec(s);
  return m ? html`<strong>${m[1]}</strong>${m[2]}` : s;
}

/** The invoice as a lit template. */
export function renderSheet(inv, { lang = 'nl', logo = null } = {}) {
  const tr = (k, v) => t(lang, k, v);
  const L = (n) => fmtNum(n, lang);
  const E = (n) => fmtEUR(n, lang);
  const D = (iso) => fmtDate(iso, lang);

  const t_ = computeTotals(inv);
  const vervalt = addDays(inv.datum, inv.betaaltermijn);
  const v = inv.van;
  const n = inv.naar;

  const regelRijen = t_.regels.map((r) => html`
    <tr>
      <td>
        <div class="omschr">${r.omschrijving}</div>
        ${r.toelichting ? html`<div class="toel">${r.toelichting}</div>` : ''}
      </td>
      <td class="c nowrap">${r.datum ? D(r.datum) : '–'}</td>
      <td class="r nowrap">${L(r.aantal)}${r.eenheid ? ` ${r.eenheid}` : ''}</td>
      <td class="r nowrap">${E(r.tarief)}</td>
      ${inv.kor ? '' : html`<td class="r nowrap">${Number(r.btw)}%</td>`}
      <td class="r nowrap">${E(r.bedrag)}</td>
    </tr>`);

  const kortingRij = t_.korting > 0 ? html`
    <div class="tot-rij"><span>${inv.korting.omschrijving || tr('doc.korting')}${inv.korting.type === 'percent' ? ` (${L(inv.korting.waarde)}%)` : ''}</span><span>− ${E(t_.korting)}</span></div>` : '';

  const btwRijen = inv.kor ? '' : t_.btwGroepen.map((g) => html`
    <div class="tot-rij"><span>${tr('doc.btwOver', { tarief: g.tarief, grondslag: E(g.grondslag) })}</span><span>${E(g.bedrag)}</span></div>`);

  const logoView = logo
    ? html`<img class="doc-logo" src=${logo} alt="">`
    : html`<div class="doc-logo doc-logo--placeholder" aria-hidden="true">${tr('doc.logoPlaceholder')}</div>`;

  const betaalRijen = [
    [tr('doc.bedragBetalen'), html`<strong>${E(t_.teBetalen)}</strong>`],
    [tr('doc.vervaldatumBetalen'), D(vervalt)],
    [tr('doc.betaaltermijn'), tr('doc.dagen', { n: inv.betaaltermijn })],
    [tr('doc.iban'), v.iban],
    [tr('doc.tnv'), v.tnv],
    [tr('doc.kenmerk'), inv.nummer],
    [tr('doc.wijze'), tr('doc.overboeking')],
  ].map(([k, val]) => html`<tr><th scope="row">${k}</th><td>${val}</td></tr>`);

  return html`
  <article class="doc" lang=${lang}>
    <header class="doc-head">
      <div class="doc-titel">
        <h1 style=${typo(inv, 'titel')}>${tr('doc.titel')}</h1>
        <dl class="meta">
          <dt>${tr('doc.nummer')}</dt><dd>${inv.nummer}</dd>
          <dt>${tr('doc.datum')}</dt><dd>${D(inv.datum)}</dd>
          <dt>${tr('doc.verval')}</dt><dd>${D(vervalt)}</dd>
        </dl>
      </div>
      ${logoView}
    </header>

    <section class="partijen" style=${typo(inv, 'partijen')}>
      <div class="partij">
        <h2>${tr('doc.van')}</h2>
        <p class="naam">${v.naam}</p>
        <p>${v.adres}<br>${v.postcode_plaats}</p>
        <p class="kleiner">${v.kvk ? html`${tr('doc.kvk')} ${v.kvk}<br>` : ''}${v.email}</p>
      </div>
      <div class="partij">
        <h2>${tr('doc.aan')}</h2>
        <p class="naam">${n.naam}</p>
        ${n.tav ? html`<p>${tr('doc.tav')} ${n.tav}</p>` : ''}
        <p>${n.adres}<br>${n.postcode_plaats}</p>
        <p class="kleiner">${n.kvk ? html`${tr('doc.kvk')} ${n.kvk}<br>` : ''}${n.email}</p>
      </div>
    </section>

    ${inv.project ? html`<p class="project" style=${typo(inv, 'project')}><span class="label">${tr('doc.specificatie')}:</span> ${inv.project}</p>` : ''}

    <table class="regels" style=${typo(inv, 'tabel')}>
      <thead>
        <tr>
          <th>${tr('doc.omschrijving')}</th>
          <th class="c">${tr('doc.dienstdatum')}</th>
          <th class="r">${tr('doc.aantal')}</th>
          <th class="r">${tr('doc.tarief')}</th>
          ${inv.kor ? '' : html`<th class="r">${tr('doc.btw')}</th>`}
          <th class="r">${tr('doc.bedrag')}</th>
        </tr>
      </thead>
      <tbody>${regelRijen}</tbody>
    </table>

    <section class="totalen" style=${typo(inv, 'totalen')}>
      <div class="tot-rij"><span>${tr('doc.subtotaal')}</span><span>${E(t_.subtotaal)}</span></div>
      ${kortingRij}
      ${inv.kor ? '' : html`<div class="tot-rij"><span>${tr('doc.netto')}</span><span>${E(t_.netto)}</span></div>${btwRijen}`}
      ${t_.verrekend > 0 ? html`
      <div class="tot-rij subtotaal-factuur"><span>${tr('doc.totaalFactuur')}</span><span>${E(t_.totaal)}</span></div>
      <div class="tot-rij"><span>${inv.verrekend.omschrijving || tr('doc.verrekend')}</span><span>− ${E(t_.verrekend)}</span></div>` : ''}
      <div class="tot-rij totaal"><span>${tr('doc.totaal')}</span><span>${E(t_.teBetalen)}</span></div>
    </section>

    ${inv.kor ? html`<div class="kor">${vet(tr('doc.kor'))}</div>` : ''}

    <section class="betaling" style=${typo(inv, 'betaling')}>
      <h2>${tr('doc.betaling')}</h2>
      <table class="betaal-tabel">
        <tbody>${betaalRijen}</tbody>
      </table>
      ${inv.opmerking ? html`<p class="opm">${inv.opmerking}</p>` : ''}
    </section>

    <footer class="doc-foot" style=${typo(inv, 'voet')}>
      <span>${v.naam} · ${v.adres} · ${v.postcode_plaats}</span>
      <span>${v.kvk ? `${tr('doc.kvk')} ${v.kvk} · ` : ''}${v.email}</span>
    </footer>
  </article>`;
}
