// Bouwt het A4-document. Dezelfde markup wordt in de preview getoond en geprint naar PDF.

import { computeTotals, fmtEUR, fmtNum, fmtDate, addDays, FONTS, DEFAULT_TYPO } from './calc.mjs';
import { t } from './i18n.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

// Typografie per sectie als inline stijl. Waarden komen uit een vaste lijst, dus veilig.
function typo(inv, sectie) {
  const s = { ...DEFAULT_TYPO[sectie], ...(inv.typografie?.[sectie] || {}) };
  const family = FONTS[s.font] || FONTS.Inter;
  return `font-family:${family};font-size:${Number(s.size) || 10}pt;font-weight:${Number(s.weight) || 400}`;
}

export function renderSheet(inv, { lang = 'nl', logo = null } = {}) {
  const tr = (k, v) => t(lang, k, v);
  const L = (n) => fmtNum(n, lang);
  const E = (n) => fmtEUR(n, lang);
  const D = (iso) => fmtDate(iso, lang);

  const t_ = computeTotals(inv);
  const vervalt = addDays(inv.datum, inv.betaaltermijn);
  const v = inv.van;
  const n = inv.naar;

  const regelRijen = t_.regels.map((r) => `
    <tr>
      <td>
        <div class="omschr">${esc(r.omschrijving)}</div>
        ${r.toelichting ? `<div class="toel">${esc(r.toelichting)}</div>` : ''}
      </td>
      <td class="c nowrap">${r.datum ? D(r.datum) : '–'}</td>
      <td class="r nowrap">${L(r.aantal)}${r.eenheid ? ` ${esc(r.eenheid)}` : ''}</td>
      <td class="r nowrap">${E(r.tarief)}</td>
      ${inv.kor ? '' : `<td class="r nowrap">${Number(r.btw)}%</td>`}
      <td class="r nowrap">${E(r.bedrag)}</td>
    </tr>`).join('');

  const kortingRij = t_.korting > 0 ? `
    <div class="tot-rij"><span>${esc(inv.korting.omschrijving || tr('doc.korting'))}${inv.korting.type === 'percent' ? ` (${L(inv.korting.waarde)}%)` : ''}</span><span>− ${E(t_.korting)}</span></div>` : '';

  const btwRijen = inv.kor ? '' : t_.btwGroepen.map((g) => `
    <div class="tot-rij"><span>${esc(tr('doc.btwOver', { tarief: g.tarief, grondslag: E(g.grondslag) }))}</span><span>${E(g.bedrag)}</span></div>`).join('');

  const logoHtml = logo
    ? `<img class="doc-logo" src="${esc(logo)}" alt="">`
    : `<div class="doc-logo doc-logo--placeholder" aria-hidden="true">${tr('doc.logoPlaceholder')}</div>`;

  const betaalRijen = [
    [tr('doc.bedragBetalen'), `<strong>${E(t_.teBetalen)}</strong>`],
    [tr('doc.vervaldatumBetalen'), D(vervalt)],
    [tr('doc.betaaltermijn'), tr('doc.dagen', { n: inv.betaaltermijn })],
    [tr('doc.iban'), esc(v.iban)],
    [tr('doc.tnv'), esc(v.tnv)],
    [tr('doc.kenmerk'), esc(inv.nummer)],
    [tr('doc.wijze'), tr('doc.overboeking')],
  ].map(([k, val]) => `<tr><th scope="row">${esc(k)}</th><td>${val}</td></tr>`).join('');

  return `
  <article class="doc" lang="${lang}">
    <header class="doc-head">
      <div class="doc-titel">
        <h1 style="${typo(inv, 'titel')}">${tr('doc.titel')}</h1>
        <dl class="meta">
          <dt>${tr('doc.nummer')}</dt><dd>${esc(inv.nummer)}</dd>
          <dt>${tr('doc.datum')}</dt><dd>${D(inv.datum)}</dd>
          <dt>${tr('doc.verval')}</dt><dd>${D(vervalt)}</dd>
        </dl>
      </div>
      ${logoHtml}
    </header>

    <section class="partijen" style="${typo(inv, 'partijen')}">
      <div class="partij">
        <h2>${tr('doc.van')}</h2>
        <p class="naam">${esc(v.naam)}</p>
        <p>${esc(v.adres)}<br>${esc(v.postcode_plaats)}</p>
        <p class="kleiner">${v.kvk ? `${tr('doc.kvk')} ${esc(v.kvk)}<br>` : ''}${esc(v.email)}</p>
      </div>
      <div class="partij">
        <h2>${tr('doc.aan')}</h2>
        <p class="naam">${esc(n.naam)}</p>
        ${n.tav ? `<p>${tr('doc.tav')} ${esc(n.tav)}</p>` : ''}
        <p>${esc(n.adres)}<br>${esc(n.postcode_plaats)}</p>
        <p class="kleiner">${n.kvk ? `${tr('doc.kvk')} ${esc(n.kvk)}<br>` : ''}${esc(n.email)}</p>
      </div>
    </section>

    ${inv.project ? `<p class="project" style="${typo(inv, 'project')}"><span class="label">${tr('doc.specificatie')}:</span> ${esc(inv.project)}</p>` : ''}

    <table class="regels" style="${typo(inv, 'tabel')}">
      <thead>
        <tr>
          <th>${tr('doc.omschrijving')}</th>
          <th class="c">${tr('doc.dienstdatum')}</th>
          <th class="r">${tr('doc.aantal')}</th>
          <th class="r">${tr('doc.tarief')}</th>
          ${inv.kor ? '' : `<th class="r">${tr('doc.btw')}</th>`}
          <th class="r">${tr('doc.bedrag')}</th>
        </tr>
      </thead>
      <tbody>${regelRijen}</tbody>
    </table>

    <section class="totalen" style="${typo(inv, 'totalen')}">
      <div class="tot-rij"><span>${tr('doc.subtotaal')}</span><span>${E(t_.subtotaal)}</span></div>
      ${kortingRij}
      ${inv.kor ? '' : `<div class="tot-rij"><span>${tr('doc.netto')}</span><span>${E(t_.netto)}</span></div>${btwRijen}`}
      ${t_.verrekend > 0 ? `
      <div class="tot-rij subtotaal-factuur"><span>${tr('doc.totaalFactuur')}</span><span>${E(t_.totaal)}</span></div>
      <div class="tot-rij"><span>${esc(inv.verrekend.omschrijving || tr('doc.verrekend'))}</span><span>− ${E(t_.verrekend)}</span></div>` : ''}
      <div class="tot-rij totaal"><span>${tr('doc.totaal')}</span><span>${E(t_.teBetalen)}</span></div>
    </section>

    ${inv.kor ? `<div class="kor">${tr('doc.kor')}</div>` : ''}

    <section class="betaling" style="${typo(inv, 'betaling')}">
      <h2>${tr('doc.betaling')}</h2>
      <table class="betaal-tabel">
        <tbody>${betaalRijen}</tbody>
      </table>
      ${inv.opmerking ? `<p class="opm">${esc(inv.opmerking)}</p>` : ''}
    </section>

    <footer class="doc-foot" style="${typo(inv, 'voet')}">
      <span>${esc(v.naam)} · ${esc(v.adres)} · ${esc(v.postcode_plaats)}</span>
      <span>${v.kvk ? `${tr('doc.kvk')} ${esc(v.kvk)} · ` : ''}${esc(v.email)}</span>
    </footer>
  </article>`;
}
