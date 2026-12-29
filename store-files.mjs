// Reading the data file (server side; takes paths, so tests use temp folders). Daily backups: shared/node/backup.mjs.
import { readJsonFile, DamagedFileError } from "../../../shared/node/files.mjs";
import { pruneDaily } from "../../../shared/node/backup.mjs";

export const MAX_INVOICES = 5000;
export const KEEP_BACKUPS = 60;

/** Deletes the oldest daily copies, keeping the newest `keep` days. */
export const pruneBackups = async (dir, keep = KEEP_BACKUPS) => pruneDaily(dir, "invoices", ".json", keep);

/** The stored data. `corrupt` is true when the file is there but does not parse (a .corrupt copy is kept); nothing may be saved then.
 * A locked or unreadable file is an error. */
export async function readStore(file) {
  let f = null, corrupt = false;
  try { f = await readJsonFile(file, null); } catch (e) { if (!(e instanceof DamagedFileError)) throw e; corrupt = true; }
  const settings = f?.settings;
  return {
    invoices: Array.isArray(f?.invoices) ? f.invoices : [],
    settings: settings && typeof settings === "object" && !Array.isArray(settings) ? settings : {},
    saved: f?.saved || null,
    ...(corrupt ? { corrupt: true } : {}),
  };
}
