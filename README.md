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

## Screenshots

Dark theme, menu on the left, 1440 x 900. Demo profile jane-doe only; example email addresses are covered with black boxes.

Invoices and Quotes: builder and preview of the demo profile jane-doe (invented studio and client; the example email addresses are boxed).

<img src="docs/screenshots/invoices.png" width="900" alt="Invoices and Quotes">

Wide screens: the same page at 1440 and 3840 wide.

<img src="docs/screenshots/invoices-1440.png" width="900" alt="Invoices and Quotes at 1440 wide">

<img src="docs/screenshots/invoices-3840.png" width="900" alt="Invoices and Quotes at 3840 wide">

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

**Coding methods.** Plain ES modules with lit-html under Trusted Types, a print layout that fits one A4 page, one versioned JSON file per profile.

<!-- showcase:end -->

## Run

Double-click `Start Invoices.cmd` (starts the Personal suite), then open `/invoices/` on port 8780. Test: `npm test`.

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
| `js/i18n.mjs`, `js/i18n-strings.mjs` | Dutch and English texts (keyed), on the shared i18n module. |
| `js/store.mjs` | Load and save through the server. |
| `js/app.mjs` | The page: form, tabs, list, settings, export. |
| `server.mjs` | Shared guard, the API and static files from a fixed allow-list. |

## Security
Shared guard first; writes need the `x-invoices-app` header and a local Origin. Data is in the user data folder, not in the repo.

## Your data and the example profile
A fresh clone needs no real data: the app opens the shipped example profile **jane-doe** (a made-up studio with invented invoices). Your own data is saved outside this repository, in the Personal user data folder on your computer, and is never committed (`data/` is git-ignored; `tests/profile-guard.test.mjs` fails if a tracked file looks like saved profile data).


Layout: page width and breakpoints come from the shared library; the app sets no width of its own.

Language and theme: English and Dutch through the suite toggle; the shell strings come from `shared/js/i18n-shell.mjs`, the language and theme choice from `shared/js/suite-prefs.mjs` (suite defaults in `shared/js/suite-config.mjs`), the same mechanism as Monoframe.

Language: the page text is in `js/i18n-strings.mjs` (English and Dutch, one key per string) and drawn with `t("key")` on the shared i18n module; the language is the suite's (`suite_lang` cookie, set before first paint by `/shared/js/boot-prefs.js`). `tests/i18n.test.mjs` checks that every key exists in both languages with the same placeholders, that none is unused, and that no new hard-coded English appears in the templates (`tests/i18n-allowlist.json`, may only shrink). Your own data is never translated.
