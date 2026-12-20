// Local server for Invoices (Monoframe invoice builder). Node built-ins and the shared helpers only.
// Data lives in data/ (git-ignored):
//   invoices.json             { v, saved, invoices: [...], settings: {...} }  (the schema is in js/calc.mjs)
//   backups/invoices-<day>.json   one copy per day, made before the first change of that day
// It answers only on this PC and only to its own page (shared guard).
//
// Served by the Personal suite only: http://localhost:8780/invoices/
import { shield } from "../../shared/node/guard.mjs";
import { userDataDir, startMirror, storageRoutes } from "../../shared/node/userdir.mjs";
import { existsSync } from "node:fs";
import { mkdir, copyFile, stat, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { send, readJson, serveFile, guard, isSharedAsset } from "../../shared/node/http.mjs";
import { serveAppFile } from "../../shared/node/asset-links.mjs";
import { demoInvoices } from "./js/demo.mjs";
import { writeAtomic, readJsonFile } from "../../shared/node/files.mjs";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)));
const SHARED = resolve(ROOT, "..", "..", "shared");
const LEGACY_DATA = join(ROOT, "data");
const DATA = userDataDir({ suite: "PersonalSuite", app: "invoices", legacy: LEGACY_DATA });   // your data lives in your AppData (PersonalSuite); the old folder is only copied from, once
const STORE = { suite: "PersonalSuite", app: "invoices", dir: DATA }; startMirror(STORE);
// Profiles: "main" is data/invoices.json (as before); every other profile is its own folder data/profiles/<name>/invoices.json.
const PROFILE_RE = /^[a-z0-9][a-z0-9-]{0,30}$/;
const fileOf = (profile) => (profile === "main" ? join(DATA, "invoices.json") : join(DATA, "profiles", profile, "invoices.json"));
const backupsOf = (profile) => (profile === "main" ? join(DATA, "backups") : join(DATA, "profiles", profile, "backups"));
/** No ?profile=: "main" (your own data) when it exists, else the shipped example profile, so a fresh clone needs no real data. */
const defaultProfile = () => (existsSync(fileOf("main")) ? "main" : "jane-doe");
function profileOf(url) {
  const p = url.searchParams.get("profile") || defaultProfile();
  if (!PROFILE_RE.test(p)) throw httpError(400, "Bad profile name (a to z, 0 to 9 and dashes)");
  return p;
}
async function listProfiles() {
  const dirs = await readdir(join(DATA, "profiles"), { withFileTypes: true }).catch(() => []);
  return ["main", ...dirs.filter((d) => d.isDirectory() && PROFILE_RE.test(d.name)).map((d) => d.name).sort()];
}
const PORT = Number(process.env.SUITE_PORT || process.env.PORT) || 8780;   // the Personal suite's port (one port per suite)
const HEADER = "x-invoices-app";
const MAX_LOGO = 600_000; // a 400 KB picture as a data URL

const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
const httpError = (status, message) => Object.assign(new Error(message), { status });

async function readData(profile = "main") {
  const f = await readJsonFile(fileOf(profile), null);
  return { invoices: Array.isArray(f?.invoices) ? f.invoices : [], settings: isObj(f?.settings) ? f.settings : {}, saved: f?.saved || null };
}

// Light checks only: the page owns the invoice rules (calc.mjs validates before a PDF is made).
function cleanInvoice(inv) {
  if (!isObj(inv) || typeof inv.id !== "string" || !/^[\w-]{1,64}$/.test(inv.id) || !Array.isArray(inv.regels)) return null;
  return { ...inv, regels: inv.regels.filter(isObj).slice(0, 500) };
}
function cleanSettings(s) {
  const out = isObj(s) ? { ...s } : {};
  if (out.logo != null && !(typeof out.logo === "string" && /^data:image\/(png|jpeg|webp|svg\+xml);base64,/.test(out.logo) && out.logo.length <= MAX_LOGO)) out.logo = null;
  return out;
}

// Writes go one at a time. `base` is the `saved` stamp the page read: if the file changed since (another tab),
// the write is refused with 409 and the page reloads, so nothing is overwritten.
let queue = Promise.resolve();
const serial = (fn) => { const p = queue.then(fn, fn); queue = p.catch(() => {}); return p; };
const writeData = (body, profile = "main") => serial(async () => {
  const FILE = fileOf(profile), BACKUPS = backupsOf(profile);
  const before = await readData(profile);
  if (body.base !== undefined && before.saved && body.base !== before.saved) throw httpError(409, "Changed in another tab; reloading.");
  const invoices = Array.isArray(body.invoices) ? body.invoices.slice(0, 5000).map(cleanInvoice).filter(Boolean) : before.invoices;
  const settings = isObj(body.settings) ? cleanSettings(body.settings) : before.settings;
  await mkdir(BACKUPS, { recursive: true });
  const day = new Date().toISOString().slice(0, 10), copy = join(BACKUPS, `invoices-${day}.json`);
  if (before.saved && !(await stat(copy).catch(() => null))) await copyFile(FILE, copy);
  const saved = new Date().toISOString();
  await writeAtomic(FILE, JSON.stringify({ v: 1, saved, invoices, settings }, null, 2) + "\n");
  return { ok: true, saved, count: invoices.length };
});

// The example profile "jane-doe" (a made-up studio) is written once, so there is always something to look at and to photograph.
(async () => {
  try {
    if (!(await stat(fileOf("jane-doe")).catch(() => null))) await writeData(demoInvoices(), "jane-doe");
  } catch (e) { console.error("demo profile:", e?.message); }
})();

async function api(req, res, url) {
  const p = url.pathname;
  if (req.method === "GET" && p === "/api/profiles") return send(res, 200, { profiles: await listProfiles(), default: defaultProfile() });
  if (req.method === "POST" && p === "/api/profiles") {
    const body = await readJson(req);
    const name = String(body?.name ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 31);
    if (!PROFILE_RE.test(name)) return send(res, 400, { error: "Give the profile a name with letters or digits" });
    if ((await listProfiles()).includes(name)) return send(res, 409, { error: "That profile exists" });
    await writeData({ invoices: [], settings: {} }, name);
    return send(res, 200, { ok: true, name });
  }
  if (req.method === "GET" && p === "/api/state") return send(res, 200, await readData(profileOf(url)));
  if (req.method === "POST" && p === "/api/state") {
    const body = await readJson(req);
    if (!Array.isArray(body.invoices) && !isObj(body.settings)) return send(res, 400, { error: "Nothing to save" });
    return send(res, 200, await writeData(body, profileOf(url)));
  }
  return send(res, 404, { error: "Not found" });
}

export const handler = async (req, res) => {
  if (shield(req, res)) return;   // privacy headers, robots.txt, no scrapers, human-pace limit for anyone but this PC
  try {
    const blocked = guard(req, { port: PORT, header: HEADER });
    if (blocked) return send(res, 403, { error: blocked });
    const url = new URL(req.url, "http://x");
    if (url.pathname.startsWith("/api/storage") && await storageRoutes(req, res, url.pathname, STORE, { send: (r, st, b) => send(r, st, b), readJson })) return;
    if (url.pathname.startsWith("/api/")) return await api(req, res, url);
    if (url.pathname.startsWith("/shared/")) {
      const rel = decodeURIComponent(url.pathname.slice("/shared/".length));
      if (!isSharedAsset(rel)) return send(res, 403, "Forbidden", "text/plain; charset=utf-8");
      return await serveFile(res, SHARED, rel);
    }
    let rel = decodeURIComponent(url.pathname).replace(/^\/+/, "");
    if (!rel || rel.endsWith("/")) rel += "index.html";
    if (!/^(index\.html|css\/[\w.-]+\.css|js\/[\w.-]+\.mjs|fonts\/[\w.-]+\.woff2|assets\/[\w.-]+\.(svg|png))$/.test(rel)) return send(res, 403, "Forbidden", "text/plain; charset=utf-8");
    return await serveAppFile(req, res, ROOT, rel, SHARED);
  } catch (err) {
    if (err.code === "ENOENT") return send(res, 404, "Not found", "text/plain; charset=utf-8");
    if (!err.status) console.error(err);
    send(res, err.status || 500, { error: err.message });
  }
};

// run on its own, or mounted by the personal suite server (one port for every personal app)
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log("Invoices runs inside the Personal suite: start personal/tray/Start Personal.cmd, then open http://localhost:8780/invoices/");
  process.exit(1);
}
