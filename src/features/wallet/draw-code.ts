import { azteccode, code128, drawingSVG, ean13, ean8, pdf417, qrcode } from "bwip-js/browser";
import type { CodeType } from "@/lib/schemas";

/** Jen kódy, které peněženka zná. Celá knihovna jich umí přes sto a byla by čtyřikrát větší. */
const encoders = { ean13, ean8, code128, qrcode, azteccode, pdf417 } satisfies Record<CodeType, unknown>;

export function drawCode(type: CodeType, text: string): string {
  const flat = type === "qrcode" || type === "azteccode" ? {} : { height: 22 };
  return encoders[type]({ bcid: type, text, scale: 3, ...flat }, drawingSVG());
}
