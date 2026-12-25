// An example invoice file for a made-up studio, so every screenshot and test can use data that belongs to nobody.
// The server writes it once as the profile "jane-doe". All names, numbers and bank details below are invented.
const LOGO = "data:image/svg+xml;base64," + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#366341"/><path d="M18 44V20h12a8 8 0 0 1 0 16h-6" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>');
const FONT = (size, weight) => ({ font: "Inter", size, weight });
const TYPO = { titel: FONT(24, 300), partijen: FONT(10, 400), project: FONT(11, 600), tabel: FONT(9.5, 400), totalen: FONT(9.5, 400), betaling: FONT(9.5, 400), voet: FONT(8, 400) };
const SELLER = { naam: "Studio Voorbeeld", adres: "Voorbeeldstraat 1", postcode_plaats: "1234 AB Voorbeeldstad", kvk: "12345678", email: "jane@example.com", iban: "NL00 BANK 0123 4567 89", tnv: "J. DOE" };
const BUYER = { naam: "Voorbeeld BV", tav: "Sam", adres: "Voorbeeldlaan 34", postcode_plaats: "5678 CD Voorbeeldstad", kvk: "87654321", email: "info@example.com" };

export function demoInvoices() {
  const line = (id, omschrijving, toelichting, datum, aantal, tarief) => ({ id, omschrijving, toelichting, datum, aantal, eenheid: "uur", tarief, btw: 21 });
  const inv = (id, nummer, datum, status, regels, extra = {}) => ({ id, nummer, datum, betaaltermijn: 14, kor: true, status, van: SELLER, naar: BUYER, project: "Voorbeeldproject A", regels, korting: null, opmerking: "Bedankt voor de fijne samenwerking!", typografie: TYPO, updatedAt: new Date().toISOString(), verrekend: null, ...extra });
  return {
    settings: { seller: SELLER, kor: true, betaaltermijn: 14, standaardTarief: 80, lang: "nl", theme: "system", logo: LOGO, typografie: TYPO },
    invoices: [
      inv("00000000-0000-4000-8000-000000000001", "2026-Q4-11-21", "2026-11-21", "verstuurd", [
        line("00000000-0000-4000-8000-0000000000a1", "Advies", "Voorbeeld van een korte toelichting", "2026-11-10", 5, 80),
        line("00000000-0000-4000-8000-0000000000a2", "Uitvoering", "Voorbeeld van een korte toelichting", "2026-11-12", 5, 80),
      ], { korting: { type: "bedrag", waarde: 100, omschrijving: "Korting" }, verrekend: { bedrag: 200, omschrijving: "Aanbetaling" } }),
      inv("00000000-0000-4000-8000-000000000002", "2026-Q4-12-05", "2026-12-05", "concept", [
        line("00000000-0000-4000-8000-0000000000b1", "Ondersteuning", "Voorbeeld van een korte toelichting", "2026-11-28", 5, 80),
      ], { project: "Voorbeeldproject B" }),
    ],
  };
}
