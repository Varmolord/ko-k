import type { CodeType } from "./schemas";
import { normalizeText } from "./text";

const luhn = (digits: string) =>
  [...digits].reverse().reduce((sum, d, i) => {
    const n = Number(d) * (i % 2 ? 2 : 1);
    return sum + (n > 9 ? n - 9 : n);
  }, 0) % 10 === 0;

/** Číslo platební karty: předčíslí karetních společností, délka a kontrolní součet. */
export function isPaymentCard(value: string): boolean {
  const digits = value.replace(/[\s-]/g, "");
  if (!/^\d{14,19}$/.test(digits) || !luhn(digits)) return false;
  return (
    /^4(\d{15}|\d{18})$/.test(digits) || // Visa
    /^(5[1-5]\d{14}|2(22[1-9]|2[3-9]\d|[3-6]\d\d|7[01]\d|720)\d{12})$/.test(digits) || // Mastercard
    /^3[47]\d{13}$/.test(digits) || // American Express
    /^3(0[0-5]|[68]\d)\d{11}$/.test(digits) || // Diners
    /^(6011|65\d\d|64[4-9]\d)\d{12}$/.test(digits) || // Discover
    /^(5018|5020|5038|6304|6759|676[1-3])\d{12,15}$/.test(digits) // Maestro
  );
}

/** Osobní doklady a bankovní údaje: strojově čitelná zóna, rodné číslo, IBAN, QR platba. */
function isDocument(value: string): boolean {
  const text = value.trim();
  return (
    /^(P[A-Z<]|I[DP<]|A[C<]|V[A-Z<])[A-Z<]{3}[A-Z0-9<]{10,}/.test(text) || text.includes("<<<") ||
    /^@[\s\S]{0,5}ANSI /.test(text) || // řidičské průkazy AAMVA
    /^\d{2}([0257][1-9]|[1368][0-2])\d{2}\/\d{3,4}$/.test(text) ||
    /^[A-Z]{2}\d{2}(\s?[A-Z0-9]{4}){3,7}[A-Z0-9\s]{0,4}$/.test(text) && /^(CZ|SK|DE|AT|PL|GB|HU)/.test(text) ||
    text.startsWith("SPD*")
  );
}
const forbiddenNames = /\b(visa|mastercard|maestro|american express|platebni|kreditni|debetni|bankovni|obcansk\S*|obcanka|op|ridic\S*|ridicak|cestovni pas|pas|pasport|rodne cislo|passport|id card|driving licen\S*|driver\S* licen\S*|credit card|debit card|payment card)\b/;

export type CardProblem = "payment" | "document" | "checksum" | "code";

export function eanValid(value: string): boolean {
  if (!/^(\d{8}|\d{13})$/.test(value)) return false;
  const digits = [...value].map(Number);
  const check = digits.pop()!;
  const sum = digits.reverse().reduce((s, d, i) => s + d * (i % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** Proč kartu nejde uložit. Kontroluje se v prohlížeči i na serveru. */
export function cardProblem({ name, codeType, codeValue }: { name: string; codeType: CodeType; codeValue: string }): CardProblem | null {
  if (isPaymentCard(codeValue)) return "payment";
  if (isDocument(codeValue)) return "document";
  const label = normalizeText(name);
  if (forbiddenNames.test(label)) return /visa|maestro|mastercard|american|platebni|kreditni|debetni|bankovni|credit|debit|payment/.test(label) ? "payment" : "document";
  if (codeType === "ean13") return /^\d{13}$/.test(codeValue) && eanValid(codeValue) ? null : "checksum";
  if (codeType === "ean8") return /^\d{8}$/.test(codeValue) && eanValid(codeValue) ? null : "checksum";
  if (codeType === "code128") return /^[\x20-\x7e]{1,80}$/.test(codeValue) ? null : "code";
  return codeValue.trim() ? null : "code";
}

/** Typ kódu pro ručně opsané číslo. Uživatel ho může změnit. */
export const guessCodeType = (value: string): CodeType => (!eanValid(value) ? "code128" : value.length === 13 ? "ean13" : "ean8");
