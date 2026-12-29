import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LOGO_TYPES, duplicateInvoice, readBackup } from '../js/records.mjs';
import { createSaver, fitsKeepalive } from '../../../../shared/js/saver.mjs';
import { dummyInvoice, validate } from '../js/calc.mjs';
import { pruneBackups, readStore } from '../store-files.mjs';

test('import gives bad and repeated ids new ones and fills missing parts', () => {
  const { invoices, settings } = readBackup([
    { id: 7, regels: [{ id: 'a' }, { id: 'a' }] },
    { id: 'same', regels: [] },
    { id: 'same', regels: [], korting: null, naar: { naam: 5 } },
    { id: 'no lines' },
  ], ['taken']);
  assert.equal(invoices.length, 3);
  assert.equal(settings, null);
  assert.equal(new Set(invoices.map((i) => i.id)).size, 3);
  for (const i of invoices) assert.match(i.id, /^[\w-]{1,64}$/);
  assert.notEqual(invoices[0].regels[0].id, invoices[0].regels[1].id);
  assert.equal(invoices[2].naar.naam, '5');
  assert.equal(invoices[2].korting.waarde, 0);
  assert.equal(invoices[0].datum, '');
  assert.ok(invoices[0].nummer && invoices[0].van.naam);
  assert.doesNotThrow(() => validate(invoices[2]));
});

test('a backup with settings is read back', () => {
  const b = readBackup({ invoices: [dummyInvoice()], settings: { betaaltermijn: 30, seller: { naam: 'Voorbeeld' } } });
  assert.equal(b.invoices.length, 1);
  assert.equal(b.settings.betaaltermijn, 30);
  assert.equal(b.settings.seller.naam, 'Voorbeeld');
});

test('a duplicate is a new draft with nothing settled', () => {
  const inv = { ...dummyInvoice(), status: 'betaald', verrekend: { bedrag: 100 } };
  const copy = duplicateInvoice(inv, [], '2026-11-15');
  assert.equal(copy.status, 'concept');
  assert.equal(copy.verrekend.bedrag, 0);
  assert.notEqual(copy.id, inv.id);
  assert.equal(inv.verrekend.bedrag, 100);
});

test('only logo types the server keeps are accepted', () => {
  assert.ok(LOGO_TYPES.test('image/svg+xml'));
  assert.ok(!LOGO_TYPES.test('image/gif'));
  assert.ok(!LOGO_TYPES.test('image/bmp'));
});

test('saves run one at a time and the last data wins', async () => {
  const sent = [], release = [];
  let current = 0;
  const saver = createSaver({ send: () => new Promise((ok) => { sent.push(current); release.push(ok); }) });
  const edit = (n) => { current = n; return saver.save(); };
  const a = edit(1), b = edit(2), c = edit(3);
  assert.deepEqual(sent, [1]);
  assert.ok(saver.busy);
  release[0]('ok');
  await a;
  assert.deepEqual(sent, [1, 3]);
  release[1]('ok');
  assert.deepEqual(await Promise.all([b, c]), ['ok', 'ok']);
  assert.ok(!saver.busy && !saver.failed);
});

test('after a conflict nothing queued is sent', async () => {
  let sent = 0;
  const saver = createSaver({ send: async () => { sent++; return 'conflict'; } });
  assert.deepEqual(await Promise.all([saver.save(), saver.save()]), ['conflict', 'conflict']);
  assert.equal(sent, 1);
  assert.ok(saver.failed);
});

test('keepalive is only for small bodies, counted in bytes', () => {
  assert.ok(fitsKeepalive('a'.repeat(1000)));
  assert.ok(!fitsKeepalive('é'.repeat(31000)));
});

test('a damaged data file is reported; only the oldest daily copies are pruned', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'invoices-test-'));
  try {
    const file = join(dir, 'invoices.json');
    assert.equal((await readStore(file)).corrupt, undefined);
    await writeFile(file, '{ broken');
    assert.equal((await readStore(file)).corrupt, true);
    for (const n of ['invoices-2026-01-01.json', 'invoices-2026-01-02.json', 'invoices-2026-01-03.json', 'other.json']) await writeFile(join(dir, n), '{}');
    await pruneBackups(dir, 2);
    const left = await readdir(dir);
    assert.ok(!left.includes('invoices-2026-01-01.json'));
    assert.ok(left.includes('invoices-2026-01-03.json') && left.includes('other.json') && left.includes('invoices.json'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('marking an invoice paid sets the paid date; other statuses clear it', async () => {
  const { setStatus } = await import('../js/records.mjs');
  const inv = { status: 'verstuurd', betaaldOp: '' };
  assert.equal(setStatus(inv, 'betaald', '2026-04-02').betaaldOp, '2026-04-02');
  assert.equal(setStatus(inv, 'betaald', '2026-05-09').betaaldOp, '2026-04-02');
  assert.equal(setStatus(inv, 'verstuurd').betaaldOp, '');
});
