# Invoices and Quotes (or1ns-web-personal-invoices)

<!-- shared:begin -->
> **How this is made.** I'm a software developer (or1n). I build and learn in the open and use AI coding assistants, mainly Claude (Anthropic), to draft, review and explain code. I design, test and decide every change myself. This is stated openly.
<!-- shared:end -->

Fill in an invoice, see the live A4 preview, and export it to PDF. Dutch and English, light and dark, KOR-proof.
This is the invoice builder from the "Factuur automatisering Monoframe" work, now part of `web-apps`. It runs locally,
keeps its data on this PC and uses the shared UI in `../../shared`.

**Start:** double-click `Start Invoices.cmd` (starts the Personal suite), then open http://localhost:8780/invoices/.
**Test:** `node --test tests/calc.test.mjs`

## What it does

- **Builder:** invoice number `YYYY-Qn-MM-DD` (with `-2`, `-3` when taken), status, date, payment term, client,
  project, lines (date, quantity, unit, rate, VAT; move, duplicate, delete), discount (amount or %), IBAN and a note.
- **KOR on:** no VAT column or amounts, plus the legal KOR text (art. 25 Wet OB). **KOR off:** VAT per rate (0%, 9%, 21%),
  grouped in the totals. The discount comes first, then VAT is worked out on the net amount.
- **Typography per section:** font, size and weight for title, parties, project, table, totals, payment and footer.
- **Export PDF** (or Ctrl+P): only the A4 document prints. Choose *Save as PDF*, A4, default margins and turn off
  headers and footers. The file name is the invoice number. Export is blocked while required fields are missing.
- **Invoices:** every invoice, searchable by number or client, with status, open, duplicate and delete.
- **Settings:** your details (From), logo, default payment term, rate and KOR.
- **Backup (JSON)** and **Import**, also to bring invoices over from the old stand-alone version (its data was in the browser).
- **Always one A4:** a long invoice is made smaller as a whole (text and spacing, same layout) until it fits one page; the preview says by how much.
- Ctrl+S saves straight away.

## How it is built

| File | What |
| --- | --- |
| `js/calc.mjs` | Pure rules: amounts, VAT, discount, invoice number, checks, example data. Tested. |
| `js/render.mjs` | The A4 document, for the preview and the PDF. |
| `js/i18n.mjs` | Dutch and English texts. |
| `js/store.mjs` | Loading and saving through the server. |
| `js/app.mjs` | The page: form, tabs, list, settings, theme, language, export. |
| `server.mjs` | The shared `guard` (this PC and this page only), the API and static files from a fixed allow-list. |
| `css/app.css` | Only what shared does not have: the builder layout, line cards and the A4 document and print styles. |
| `css/fonts.css`, `fonts/` | Inter, Roboto, Lato and Playfair Display, stored with the app (SIL Open Font License), so the page makes no outside requests. |
| `data/` | Git-ignored. `invoices.json` (invoices and settings), plus `backups/invoices-<day>.json`, one copy per day before the first change. |

**From shared:** `tokens`, `layout` and `components` (topbar, tabs, seg, buttons, inputs, check, search box), plus
`ui` (tabs), `dialog` (asks before you delete) and `feedback` (toasts).

**Safe writes:** every save sends the version it read. If another tab saved in between, the server answers 409 and the
page reloads instead of overwriting.
