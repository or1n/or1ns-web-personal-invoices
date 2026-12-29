// Page and document strings: every key in EN and NL with the same placeholders, no unused keys,
// and no new hard-coded user-visible text in the templates (tests/i18n-allowlist.json lists legacy fragments and may only shrink).
import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { checkApp } from "../../../../shared/js/i18n-check.mjs";
import { STRINGS } from "../js/i18n-strings.mjs";

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
test("EN and NL dictionaries agree, no unused keys, no new hard-coded text", () => {
  const problems = checkApp({ strings: STRINGS, dir: at("../js"), allowlistFile: at("./i18n-allowlist.json"), skip: ["demo.mjs"] });
  assert.deepEqual(problems, []);
});
