# Invoices and Quotes

**Invoices and quotes with a live A4 preview and PDF export**

![Node 26](https://img.shields.io/badge/Node_26-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white) ![lit-html](https://img.shields.io/badge/lit--html-324FFF?style=flat-square&logo=lit&logoColor=white) ![no build step](https://img.shields.io/badge/no_build_step-555555?style=flat-square) [![Apache 2.0](https://img.shields.io/badge/licence-Apache_2.0-blue?style=flat-square)](LICENSE)

[What it does](#what-it-does) · [Features](#features) · [How it is built](#how-it-is-built) · [Run](#run) · [Security](#security) · [Credits](#credits-and-licence)

<img src="docs/screenshots/invoices.png" width="900" alt="Invoices and Quotes">

## What it does

- Clients, lines, VAT, discounts and invoice numbers.
- A live A4 preview that is also what prints.
- A searchable list of every invoice and quote.

Screenshots use the invented demo profile `jane-doe`; dark theme.

<details>
<summary><b>More screenshots (2)</b></summary>
<br>

Wide screens: the same page at 1440 and 3840 wide.

<img src="docs/screenshots/invoices-1440.png" width="900" alt="Invoices and Quotes">

<img src="docs/screenshots/invoices-3840.png" width="900" alt="Invoices and Quotes">

</details>

## Features

| Feature | What you get |
| --- | --- |
| **Client and project** | Customer details, invoice number, date, payment terms and the small business scheme (KOR) switch. |
| **Lines, discount and totals** | Lines with description, date, quantity, rate and VAT, a discount, and an amount already settled. |
| **Live A4 preview** | The invoice as it prints or saves as PDF, in Dutch or English. |
| **Invoice list** | All invoices and quotes with their status. |
| **Settings** | Seller details, logo, default rate and payment terms, and fonts per part of the invoice. |
| **Profiles** | Each profile keeps its own invoices and settings. "main" is your own data; the profile picker in the top bar switches (`?profile=<name>`) and "+ Profile" makes a new one. The example profile "jane-doe" is created on first start. |
| **Backup** | Export and import all invoices as JSON. |

<details>
<summary><b>Feature screenshots (5)</b></summary>
<br>

**Client and project**

<img src="docs/screenshots/f1-client.png" width="900" alt="Client and project">

**Lines, discount and totals**

<img src="docs/screenshots/f2-lines.png" width="900" alt="Lines, discount and totals">

**Live A4 preview**

<img src="docs/screenshots/f3-preview.png" width="900" alt="Live A4 preview">

**Invoice list**

<img src="docs/screenshots/f3-list.png" width="900" alt="Invoice list">

**Settings**

<img src="docs/screenshots/f4-settings.png" width="900" alt="Settings">

</details>

## How it is built

<img src="docs/diagrams/how-it-works.svg" width="900" alt="How Invoices and Quotes works">

| Layer | How |
| --- | --- |
| **Front end** | Plain ES modules drawn with lit-html; Trusted Types and a strict Content-Security-Policy; styling from the shared library only; flat theme, English and Dutch |
| **Back end** | Personal suite server on port 8780, plain `node:http`, no packages |
| **Data** | `invoices.json` per profile; atomic, conflict-checked, with a daily backup; money rules are pure and tested |
| **Speed** | Fingerprinted files cached for a year, ETag revalidation (304), gzip and brotli |
| **Safety** | Shared server guard: security headers, cross-site write check, rate limit with timed blocks; fonts served locally, so the page makes no outside requests |
| **Quality** | `node:test` files next to the code; type check, lint, raw-HTML and secret scan before every release |

<details>
<summary><b>Coding notes</b></summary>
<br>

- **Money rules are pure and tested.** `js/calc.mjs` (amounts, VAT, discount order, invoice number, checks, schema) has no DOM; `tests/calc.test.mjs` covers it.
- **Print is the product.** `js/render.mjs` draws the A4 document once for both the preview and the print; `css/app.css` holds only the builder layout and print rules.
- **Safe writes.** The server writes `invoices.json` atomically, one write at a time, and the page sends the `saved` stamp it read; another tab saving first gives a 409 and a reload, never an overwrite. A daily copy goes to `backups/invoices-<day>.json` before the first change. The page also saves with `keepalive` on close when the body is small.
- **No outside requests.** Inter, Roboto, Lato and Playfair Display are stored in `fonts/` (SIL Open Font License).
- **Shared parts used:** tokens, layout and components CSS, `ui` (tabs), `dialog` (asks before delete), `feedback` (toasts); drawn with lit-html through `shared/js/view.mjs`.

</details>

## Run

Needs Windows 11 or any OS with **Node 26**, inside the [web apps checkout](https://github.com/or1n/or1ns-web-apps) (it provides `shared/`).

Double-click `Start Invoices.cmd`, or start the Personal suite, then open `http://localhost:8780/invoices/`:

```powershell
node personal/tray/server.mjs
```

## Security

Listens on this PC only; writes need the app's own header and a local Origin. Your data is saved outside the repository.

Report a problem privately through this repository's GitHub security advisories.

## Related

**Personal suite:** [Planner](https://github.com/or1n/or1ns-web-personal-planner) · [Resume Builder](https://github.com/or1n/or1ns-web-personal-resume) · [Expense Splitter](https://github.com/or1n/or1ns-web-personal-splitter) · [Home Inventory](https://github.com/or1n/or1ns-web-personal-home-inventory) · [App Inventory](https://github.com/or1n/or1ns-web-personal-app-inventory) · [Tray](https://github.com/or1n/or1ns-web-personal-tray)

[All repositories](https://github.com/or1n/or1ns-web-apps) · [Shared UI library](https://github.com/or1n/or1ns-web-shared)

## Credits and licence

Code and design by or1n, under the [Apache License 2.0](LICENSE) ([NOTICE](NOTICE)). Third-party material is listed in [CREDITS.md](CREDITS.md) and keeps its own terms.

<!-- shared:begin -->
> [!NOTE]
> **How this is made.** I'm a software developer (or1n). I build and learn in the open and use AI coding assistants, mainly Claude (Anthropic), to draft, review and explain code. I design, test and decide every change myself.
<!-- shared:end -->
