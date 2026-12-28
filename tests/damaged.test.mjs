// A damaged data file is never saved over, and the first change of a day keeps a copy. Temporary folder, made-up data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";

const root = mkdtempSync(join(tmpdir(), "invoices-server-")), data = join(root, "PersonalSuite", "invoices");
mkdirSync(data, { recursive: true });   // made first, so nothing is copied in from an older location
process.env.MSC_DATA_ROOT = root;
process.on("exit", () => rmSync(root, { recursive: true, force: true }));
const { handler, demoReady, setInvoicePaid } = await import("../server.mjs");
await demoReady;

const save = (profile, body) => new Promise((done, fail) => {
  const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), {
    method: "POST", url: `/api/state?profile=${profile}`, socket: { remoteAddress: "127.0.0.1" },
    headers: { host: "localhost:8780", "content-type": "application/json", "x-invoices-app": "1" },
  });
  const headers = {};
  const res = {
    statusCode: 200, headersSent: false,
    setHeader: (k, v) => { headers[k.toLowerCase()] = v; }, getHeader: (k) => headers[k.toLowerCase()], hasHeader: (k) => k.toLowerCase() in headers, removeHeader: (k) => { delete headers[k.toLowerCase()]; },
    writeHead(status) { this.statusCode = status; this.headersSent = true; return this; },
    write() {}, on() {}, once() {}, emit() {},
    end(c) { done({ status: this.statusCode, body: String(c ?? "") }); },
  };
  handler(req, res).catch(fail);
});

test("a save over a damaged file is refused and the file stays as it is", async () => {
  const file = join(data, "invoices.json");
  writeFileSync(file, "{half");
  const out = await save("main", { invoices: [], settings: {} });
  assert.equal(out.status, 500);
  assert.match(out.body, /damaged/);
  assert.equal(readFileSync(file, "utf8"), "{half");
});

test("marking paid keeps a copy of the day first", async () => {
  const folder = join(data, "profiles", "jane-doe"), stored = () => JSON.parse(readFileSync(join(folder, "invoices.json"), "utf8"));
  const inv = stored().invoices.find((i) => i.status !== "concept");
  await setInvoicePaid("jane-doe", inv.id, "2020-01-02");
  assert.equal(stored().invoices.find((i) => i.id === inv.id).betaaldOp, "2020-01-02");
  assert.equal(readdirSync(join(folder, "backups")).filter((f) => /^invoices-\d{4}-\d{2}-\d{2}\.json$/.test(f)).length, 1);
});
