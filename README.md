# Invoices and Quotes (or1ns-web-personal-invoices)

**Invoices and quotes with a live A4 preview and PDF export**

<!-- shared:begin -->
> **How this is made.** I'm a software developer (or1n). I build and learn in the open and use AI coding assistants, mainly Claude (Anthropic), to draft, review and explain code. I design, test and decide every change myself. This is stated openly.
<!-- shared:end -->

<!-- showcase:begin -->

[![Open repo](https://img.shields.io/badge/Open%20repo-or1ns--web--personal--invoices-2ea043?style=for-the-badge&logo=github)](https://github.com/or1n/or1ns-web-personal-invoices)

**MSClassic:** [Hub (Wiki)](https://github.com/or1n/or1ns-web-msclassic-hub) · [Sin Builder](https://github.com/or1n/or1ns-web-msclassic-sin-builder) · [Scroll Lab](https://github.com/or1n/or1ns-web-msclassic-scroll-lab) · [Market](https://github.com/or1n/or1ns-web-msclassic-market) · [NX Portfolio](https://github.com/or1n/or1ns-web-msclassic-nx-portfolio) · [Chrome extension](https://github.com/or1n/or1ns-web-msclassic-market-chromium-extension) · [Tray](https://github.com/or1n/or1ns-web-msclassic-tray)  
**Personal:** [Planner](https://github.com/or1n/or1ns-web-personal-planner) · [Resume Builder](https://github.com/or1n/or1ns-web-personal-resume) · [Invoices](https://github.com/or1n/or1ns-web-personal-invoices) · [Expense Splitter](https://github.com/or1n/or1ns-web-personal-splitter) · [App Inventory](https://github.com/or1n/or1ns-web-personal-app-inventory) · [Tray](https://github.com/or1n/or1ns-web-personal-tray)  
**Monoframe:** [Monoframe site](https://github.com/or1n/or1ns-web-monoframe)  
**Shared base:** [Shared UI/UX library](https://github.com/or1n/or1ns-web-shared)

**Theme.** A flat, non-pixel theme with its own loading screen (percent, time left). The pixel-art style is only for the MapleStory Classic web apps, MWatch and the Chrome extension.

### How Invoices works

![How Invoices works](docs/diagrams/how-it-works.svg)

![Invoices with the example profile](docs/screenshots/00-app.png)

All screenshots use the built-in example profile "jane-doe": a made-up studio, client and bank details.

## Features

### Client and project
Customer details, invoice number, date, payment terms and the small business scheme (KOR) switch.

<img src="docs/screenshots/f1-client.png" width="446" alt="Client form">

### Lines, discount and totals
Lines with description, date, quantity, rate and VAT, a discount, and an amount already settled.

<img src="docs/screenshots/f2-lines.png" width="446" alt="Invoice lines">

### Live A4 preview
The invoice as it prints or saves as PDF, in Dutch or English.

<img src="docs/screenshots/f3-preview.png" width="640" alt="A4 preview">

### Invoice list
All invoices and quotes with their status.

<img src="docs/screenshots/f3-list.png" width="900" alt="Invoice list">

### Settings
Seller details, logo, default rate and payment terms, and fonts per part of the invoice.

<img src="docs/screenshots/f4-settings.png" width="900" alt="Settings">

### Profiles
Each profile keeps its own invoices and settings. "main" is your own data; the profile picker in the top bar switches (`?profile=<name>`) and "+ Profile" makes a new one. The example profile "jane-doe" is created on first start.

**Stack.** Front end: plain ES modules drawn with lit-html (Trusted Types and a strict CSP), flat non-pixel theme. Back end: the Personal suite server (Node 26, `node:http`) on port 8780, saving to local JSON files.

<!-- showcase:end -->

Fill in an invoice, see the live A4 preview, and export it to PDF. Dutch and English, light and dark, KOR-proof.
Runs locally, keeps its data on this PC and uses the shared UI in `../../shared`.

**Start:** double-click `Start Invoices.cmd` (starts the Personal suite), then open http://localhost:8780/invoices/.
**Test:** `npm test` (`node --test tests/calc.test.mjs`)

## Features

### Invoice builder
- Invoice number in the form `YYYY-Qn-MM-DD`, with `-2`, `-3` when taken.
- Client, project, payment term, status, IBAN and a note.
- Lines with date, quantity, unit, rate and VAT; move, duplicate and delete them.
- Discount as an amount or a percentage.

### VAT and KOR
- KOR on: no VAT column and the legal KOR text.
- KOR off: VAT per rate (0%, 9%, 21%), grouped in the totals.
- Discount comes first, then VAT is worked out on the net amount.

### A4 preview and PDF
- Live A4 preview of the invoice.
- Long invoices are scaled to fit one page, and the preview says by how much.
- Export PDF (or Ctrl+P) is named after the invoice number and is blocked while required fields are missing.

### Data
- Invoices list with search, open, duplicate and delete.
- Settings for your details, logo and defaults.
- Backup (JSON) and import, also for the old stand-alone version.
- Dutch and English, light and dark.

## What it does
- **Builder:** invoice number `YYYY-Qn-MM-DD` (with `-2`, `-3` when taken), status, date, payment term, client, project, lines (date, quantity, unit, rate, VAT; move, duplicate, delete), discount (amount or %), IBAN and a note.
- **KOR on:** no VAT column or amounts, plus the legal KOR text (art. 25 Wet OB). **KOR off:** VAT per rate (0%, 9%, 21%), grouped in the totals. The discount comes first, then VAT is worked out on the net amount.
- **Typography per section** for title, parties, project, table, totals, payment and footer.
- **Export PDF** (or Ctrl+P): only the A4 document prints; the file name is the invoice number; export is blocked while required fields are missing.
- **Always one A4:** a long invoice is scaled down as a whole until it fits one page; the preview says by how much.
- **Invoices** list (search, open, duplicate, delete), **Settings** (your details, logo, defaults), **Backup (JSON)** and **Import**, also for the old stand-alone version. Ctrl+S saves straight away.

## How it works and how it is coded
- **Money rules are pure and tested.** `js/calc.mjs` (amounts, VAT, discount order, invoice number, checks, schema) has no DOM; `tests/calc.test.mjs` covers it.
- **Print is the product.** `js/render.mjs` draws the A4 document once for both the preview and the print; `css/app.css` holds only the builder layout and print rules.
- **Safe writes.** The server writes `invoices.json` atomically, one write at a time, and the page sends the `saved` stamp it read; another tab saving first gives a 409 and a reload, never an overwrite. A daily copy goes to `backups/invoices-<day>.json` before the first change. The page also saves with `keepalive` on close when the body is small.
- **No outside requests.** Inter, Roboto, Lato and Playfair Display are stored in `fonts/` (SIL Open Font License).
- **Shared parts used:** tokens, layout and components CSS, `ui` (tabs), `dialog` (asks before delete), `feedback` (toasts); drawn with lit-html through `shared/js/view.mjs`.

## Files
| File | What |
| --- | --- |
| `js/calc.mjs` | Pure rules, tested. |
| `js/render.mjs` | The A4 document. |
| `js/i18n.mjs` | Dutch and English texts. |
| `js/store.mjs` | Load and save through the server. |
| `js/app.mjs` | The page: form, tabs, list, settings, export. |
| `server.mjs` | Shared guard, the API and static files from a fixed allow-list. |

## Security
Shared guard first; writes need the `x-invoices-app` header and a local Origin. Data is in the user data folder, not in the repo.
