import type { CodeType } from "./schemas";

export type ScannedCode = { value: string; type: CodeType };

const types: Record<string, CodeType> = {
  EAN13: "ean13", UPCA: "ean13", EAN8: "ean8", Code128: "code128",
  QRCode: "qrcode", QRCodeModel2: "qrcode", Aztec: "azteccode", AztecCode: "azteccode", PDF417: "pdf417",
};

let library: Promise<typeof import("zxing-wasm/reader")> | null = null;

/** Čtečka ZXing se stáhne až při prvním skenu a z našeho webu, ne z cizího serveru. */
function reader() {
  library ??= import("zxing-wasm/reader").then((zxing) => {
    const wasm = new URL("zxing-wasm/reader/zxing_reader.wasm", import.meta.url).href;
    zxing.prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? wasm : prefix + path) } });
    return zxing;
  });
  library.catch(() => (library = null));
  return library;
}

/** Přečte první podporovaný kód. Obrázek zůstává v zařízení. */
export async function readCode(image: ImageData | Blob): Promise<ScannedCode | null> {
  const { readBarcodes } = await reader();
  const found = await readBarcodes(image, {
    formats: ["EAN13", "UPCA", "EAN8", "Code128", "QRCode", "Aztec", "PDF417"], tryHarder: true, maxNumberOfSymbols: 1,
  });
  const code = found.find((c) => c.isValid && c.text);
  const type = code && types[code.format.replace(/[\s-]/g, "")];
  if (!code || !type) return null;
  // UPC-A je EAN-13 s nulou na začátku.
  return { value: type === "ean13" ? code.text.padStart(13, "0") : code.text, type };
}
