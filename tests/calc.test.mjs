import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  invoiceNumber, addDays, lineAmount, computeTotals, validate,
  newInvoice, dummyInvoice, DEFAULT_SETTINGS,
} from '../js/calc.mjs';

const FILLED = { ...DEFAULT_SETTINGS, seller: { ...DEFAULT_SETTINGS.seller, naam: 'Studio Voorbeeld', iban: 'NL00 BANK 0123 4567 89' } };

test('factuurnummer volgt JJJJ-Qn-MM-DD', () => {
  assert.equal(invoiceNumber('2026-11-15'), '2026-Q4-11-15');
  assert.equal(invoiceNumber('2026-06-30'), '2026-Q2-06-30');
  assert.equal(invoiceNumber('2026-01-01'), '2026-Q1-01-01');
});

test('factuurnummer krijgt volgnummer bij dubbele datum', () => {
  assert.equal(invoiceNumber('2026-11-15', ['2026-Q4-11-15']), '2026-Q4-11-15-2');
  assert.equal(invoiceNumber('2026-11-15', ['2026-Q4-11-15', '2026-Q4-11-15-2']), '2026-Q4-11-15-3');
});

test('vervaldatum telt dagen op, ook over de maandgrens', () => {
  assert.equal(addDays('2026-11-15', 14), '2026-11-29');
  assert.equal(addDays('2026-12-25', 14), '2027-01-08');
});

test('regelbedrag = aantal × tarief, afgerond op centen', () => {
  assert.equal(lineAmount({ aantal: 10, tarief: 70 }), 700);
  assert.equal(lineAmount({ aantal: 3, tarief: 0.333 }), 1.0);
  assert.equal(lineAmount({ aantal: '2', tarief: '12.5' }), 25);
});

test('KOR: geen btw, totaal = subtotaal', () => {
  const inv = { kor: true, regels: [{ aantal: 10, tarief: 70, btw: 21 }], korting: { type: 'bedrag', waarde: 0 } };
  const t = computeTotals(inv);
  assert.equal(t.subtotaal, 700);
  assert.equal(t.btwTotaal, 0);
  assert.equal(t.btwGroepen.length, 0);
  assert.equal(t.totaal, 700);
});

test('geen KOR: btw per tarief, gegroepeerd', () => {
  const inv = {
    kor: false,
    regels: [
      { aantal: 1, tarief: 100, btw: 21 },
      { aantal: 1, tarief: 100, btw: 21 },
      { aantal: 1, tarief: 50, btw: 9 },
    ],
    korting: { type: 'bedrag', waarde: 0 },
  };
  const t = computeTotals(inv);
  assert.equal(t.subtotaal, 250);
  assert.deepEqual(t.btwGroepen.map((g) => [g.tarief, g.grondslag, g.bedrag]), [
    [9, 50, 4.5],
    [21, 200, 42],
  ]);
  assert.equal(t.btwTotaal, 46.5);
  assert.equal(t.totaal, 296.5);
});

test('korting in procenten werkt op subtotaal', () => {
  const inv = { kor: true, regels: [{ aantal: 10, tarief: 70 }], korting: { type: 'percent', waarde: 5 } };
  const t = computeTotals(inv);
  assert.equal(t.korting, 35);
  assert.equal(t.totaal, 665);
});

test('korting nooit groter dan subtotaal', () => {
  const inv = { kor: true, regels: [{ aantal: 1, tarief: 100 }], korting: { type: 'bedrag', waarde: 999 } };
  const t = computeTotals(inv);
  assert.equal(t.korting, 100);
  assert.equal(t.totaal, 0);
});

test('btw wordt berekend over het bedrag na korting', () => {
  const inv = {
    kor: false,
    regels: [{ aantal: 1, tarief: 100, btw: 21 }],
    korting: { type: 'percent', waarde: 10 },
  };
  const t = computeTotals(inv);
  assert.equal(t.netto, 90);
  assert.equal(t.btwTotaal, 18.9);
  assert.equal(t.totaal, 108.9);
});

test('validatie: lege factuur geeft fouten, dummy-factuur niet', () => {
  const leeg = newInvoice({ settings: DEFAULT_SETTINGS });
  assert.ok(validate(leeg).length > 0);
  assert.ok(validate(leeg).some((f) => f.includes('Klantnaam')));
  assert.deepEqual(validate(dummyInvoice({ settings: FILLED })), []);
});

test('validatie: korting boven 100% en aantal 0 worden afgekeurd', () => {
  const inv = dummyInvoice();
  inv.korting = { type: 'percent', waarde: 150 };
  inv.regels[0].aantal = 0;
  const f = validate(inv);
  assert.ok(f.some((x) => x.includes('Kortingspercentage')));
  assert.ok(f.some((x) => x.includes('aantal')));
});

test('reeds verrekend komt na korting en btw van het totaal af', async () => {
  const { computeTotals } = await import('../js/calc.mjs');
  const inv = { kor: true, regels: [{ aantal: 10, tarief: 80 }], korting: { type: 'bedrag', waarde: 100 }, verrekend: { bedrag: 200 } };
  const t = computeTotals(inv);
  assert.equal(t.totaal, 700);
  assert.equal(t.verrekend, 200);
  assert.equal(t.teBetalen, 500);
  const btw = computeTotals({ kor: false, regels: [{ aantal: 1, tarief: 100, btw: 21 }], verrekend: { bedrag: 500 } });
  assert.equal(btw.teBetalen, 0); // nooit meer dan het totaal
});
