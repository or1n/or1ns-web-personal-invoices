// An example invoice file for a made-up studio, so every screenshot and test can use data that belongs to nobody.
// The server writes it once as the profile "jane-doe". All names, numbers and bank details below are invented.
const LOGO = "data:image/svg+xml;base64," + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#366341"/><path d="M18 44V20h12a8 8 0 0 1 0 16h-6" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>');
const FONT = (size, weight) => ({ font: "Inter", size, weight });
const TYPO = { titel: FONT(24, 300), partijen: FONT(10, 400), project: FONT(11, 600), tabel: FONT(9.5, 400), totalen: FONT(9.5, 400), betaling: FONT(9.5, 400), voet: FONT(8, 400) };
const SELLER = { naam: "Studio Voorbeeld", adres: "Voorbeeldstraat 1", postcode_plaats: "1234 AB Voorbeeldstad", kvk: "12345678", email: "jane@example.com", iban: "NL00 BANK 0123 4567 89", tnv: "J. DOE" };
const BUYER = { naam: "Voorbeeld Styling", tav: "Sam", adres: "Voorbeeldlaan 34", postcode_plaats: "5678 CD Voorbeeldstad", kvk: "87654321", email: "info@example.com" };

export function demoInvoices() {
  const line = (id, omschrijving, toelichting, datum, aantal, tarief) => ({ id, omschrijving, toelichting, datum, aantal, eenheid: "uur", tarief, btw: 21 });
  const inv = (id, nummer, datum, status, regels, extra = {}) => ({ id, nummer, datum, betaaltermijn: 14, kor: true, status, van: SELLER, naar: BUYER, project: "Teamfotografie op locatie: Voorbeeld Styling", regels, korting: null, opmerking: "Bedankt voor de fijne samenwerking!", typografie: TYPO, updatedAt: new Date().toISOString(), verrekend: null, ...extra });
  return {
    settings: { seller: SELLER, kor: true, betaaltermijn: 14, standaardTarief: 75, lang: "nl", theme: "system", logo: LOGO, typografie: TYPO },
    invoices: [
      inv("00000000-0000-4000-8000-000000000001", "2026-Q4-11-21", "2026-11-21", "verstuurd", [
        line("00000000-0000-4000-8000-0000000000a1", "Fotoshoot team op locatie", "13:00–16:30 · kennismaking, werkwijze en inspiratie; studiolicht op locatie", "2026-10-02", 3.5, 75),
        line("00000000-0000-4000-8000-0000000000a2", "Nabewerking en levering", "Foto's doorlopen, selecteren, retoucheren en online opleveren", "2026-10-02", 4, 75),
      ], { korting: { type: "bedrag", waarde: 50, omschrijving: "Speciale korting" }, verrekend: { bedrag: 30, omschrijving: "Reeds verrekend" } }),
      inv("00000000-0000-4000-8000-000000000002", "2026-Q4-12-05", "2026-12-05", "concept", [
        line("00000000-0000-4000-8000-0000000000b1", "Huisstijl en logo", "Schetsen, uitwerking en bronbestanden", "2026-11-28", 6, 75),
      ], { project: "Huisstijl Voorbeeld Styling" }),
    ],
  };
}
