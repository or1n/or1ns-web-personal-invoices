// Reading the data file and keeping the daily backups tidy (server side; takes paths, so tests use temp folders).
import { existsSync } from "node:fs";
import { readdir, unlink } from "node:fs/promises";
import { join } from "node:path";
import { readJsonFile } from "../../shared/node/files.mjs";

export const MAX_INVOICES = 5000;
export const KEEP_BACKUPS = 60;

/** The stored data. `corrupt` is true when the file is there but does not parse (readJsonFile keeps a .corrupt copy). */
export async function readStore(file) {
  const f = await readJsonFile(file, null);
  const settings = f?.settings;
  return {
    invoices: Array.isArray(f?.invoices) ? f.invoices : [],
    settings: settings && typeof settings === "object" && !Array.isArray(settings) ? settings : {},
    saved: f?.saved || null,
    ...(f === null && existsSync(file) ? { corrupt: true } : {}),
  };
}

/** Deletes the oldest daily copies, keeping the newest `keep` days. Only files this app names itself are touched. */
export async function pruneBackups(dir, keep = KEEP_BACKUPS) {
  const days = (await readdir(dir).catch(() => [])).filter((n) => /^invoices-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort();
  for (const name of days.slice(0, Math.max(0, days.length - keep))) await unlink(join(dir, name)).catch(() => {});
}
