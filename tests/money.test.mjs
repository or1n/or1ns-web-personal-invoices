import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, computeTotals, fmtDate, invoiceNumber, numberForDate, round2, validate, dummyInvoice } from '../js/calc.mjs';

const line = (aantal, tarief, btw = 21) => ({ aantal, tarief, btw });
const sum = (list) => round2(list.reduce((s, x) => s + x, 0));

test('half a cent rounds up, also below zero', () => {
  assert.equal(round2(1.005), 1.01);
  assert.equal(round2(0.5 * 2.01), 1.01);
  assert.equal(round2(8.575), 8.58);
  assert.equal(round2(-1.005), -1.01);
  assert.equal(round2('x'), 0);
});

test('VAT with a discount: the bases add up to the net and VAT follows the printed base', () => {
  const t = computeTotals({ kor: false, regels: [line(1, 10), line(1, 10), line(1, 10)], korting: { type: 'bedrag', waarde: 10 } });
  assert.equal(t.netto, 20);
  assert.equal(t.btwGroepen[0].grondslag, 20);
  assert.equal(t.btwTotaal, 4.2);
  assert.equal(t.totaal, 24.2);
});

test('VAT with a discount over three rates: the rounding remainder stays inside the groups', () => {
  const t = computeTotals({ kor: false, regels: [line(1, 10, 0), line(1, 10, 9), line(1, 10, 21)], korting: { type: 'bedrag', waarde: 10 } });
  assert.equal(sum(t.btwGroepen.map((g) => g.grondslag)), t.netto);
  for (const g of t.btwGroepen) assert.equal(g.bedrag, round2((g.grondslag * g.tarief) / 100));
  assert.equal(t.totaal, round2(t.netto + t.btwTotaal));
});

test('VAT with a percentage discount and an amount already settled', () => {
  const t = computeTotals({ kor: false, regels: [line(10, 80), line(10, 20, 9)], korting: { type: 'percent', waarde: 10 }, verrekend: { bedrag: 100 } });
  assert.deepEqual(t.btwGroepen.map((g) => [g.tarief, g.grondslag, g.bedrag]), [[9, 180, 16.2], [21, 720, 151.2]]);
  assert.equal(t.totaal, 1067.4);
  assert.equal(t.teBetalen, 967.4);
});

test('an empty or half-typed date never throws and gives no number', () => {
  for (const d of ['', undefined, '2026-1', 'x']) {
    assert.equal(addDays(d, 14), '');
    assert.equal(fmtDate(d), '');
    assert.equal(invoiceNumber(d ?? ''), '');
  }
  assert.equal(addDays('2026-11-15', 1e12), '');
});

test('only a draft with a complete date is renumbered', () => {
  const inv = { nummer: 'A', status: 'concept', datum: '2026-11-15' };
  assert.equal(numberForDate(inv), '2026-Q4-11-15');
  assert.equal(numberForDate({ ...inv, datum: '' }), 'A');
  assert.equal(numberForDate({ ...inv, status: 'verstuurd' }), 'A');
  assert.equal(numberForDate({ ...inv, status: 'betaald' }), 'A');
});

test('placeholder seller details block the export', () => {
  const f = validate(dummyInvoice());
  assert.ok(f.some((x) => x.includes('bedrijfsnaam')));
  assert.ok(f.some((x) => x.includes('IBAN')));
});
