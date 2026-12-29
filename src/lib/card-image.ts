/** Poměr stran platební i věrnostní karty podle ISO 7810. */
export const CARD_RATIO = 85.6 / 54;
/** `wide` a `tall` je velikost ořezu proti tvaru karty. Obrázek se jimi nedeformuje, jen je z něj vidět víc nebo míň. */
export type Placement = { rotation: number; zoom: number; wide: number; tall: number; x: number; y: number };
export const centered: Placement = { rotation: 0, zoom: 1, wide: 1, tall: 1, x: 0, y: 0 };
export const LIMITS = { zoom: { min: 0.3, max: 5 }, wide: { min: 0.3, max: 1 }, tall: { min: 0.3, max: 1.8 } };

/** Velikost ořezu a kam do něj obrázek nakreslit, když je karta široká `width`. Přiblížení 1 právě vyplní tvar karty. */
export function place(image: { width: number; height: number }, { rotation, zoom, wide, tall, x, y }: Placement, width: number) {
  const within = (value: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, value)) || 0;
  const height = width / CARD_RATIO;
  const frame = { width: Math.round(width * within(wide, LIMITS.wide)), height: Math.round(height * within(tall, LIMITS.tall)) };
  const [w, h] = rotation % 180 ? [image.height, image.width] : [image.width, image.height];
  // Měřítko určuje karta, ne ořez, takže se obrázek při změně ořezu nehne.
  const scale = Math.max(width / w, height / h) * within(zoom, LIMITS.zoom);
  const [roomX, roomY] = [Math.abs(w * scale - frame.width) / 2, Math.abs(h * scale - frame.height) / 2];
  return { frame, scale, x: within(x * width, { min: -roomX, max: roomX }), y: within(y * height, { min: -roomY, max: roomY }) };
}

/** Nakreslí ořez a nastaví podle něj rozměry plátna. Prázdné místo zůstává průhledné. */
export function drawCard(canvas: HTMLCanvasElement, image: ImageBitmap, placement: Placement, width: number) {
  const { frame, scale, x, y } = place(image, placement, width);
  // Nastavení rozměrů plátno zároveň vymaže.
  canvas.width = frame.width;
  canvas.height = frame.height;
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.translate(frame.width / 2 + x, frame.height / 2 + y);
  context.rotate((placement.rotation * Math.PI) / 180);
  context.scale(scale, scale);
  context.drawImage(image, -image.width / 2, -image.height / 2);
}

/**
 * Obrázek karty jako data URL do dané velikosti. Peněženka se načítá s každou stránkou, proto musí být malý.
 * Překreslením zmizí i údaje o místě a zařízení z fotky.
 */
export function encodeCard(source: HTMLCanvasElement, background: string, maxBytes = CARD_BYTES): string {
  let smallest = "";
  for (const longest of [560, 440, 340, 260]) {
    const shrink = longest / Math.max(source.width, source.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(source.width * shrink));
    canvas.height = Math.max(1, Math.round(source.height * shrink));
    const context = canvas.getContext("2d")!;
    context.imageSmoothingQuality = "high";
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.8, 0.65, 0.5]) {
      const webp = canvas.toDataURL("image/webp", quality);
      if (webp.startsWith("data:image/webp")) smallest = webp;
      else {
        // Safari WebP zapisovat neumí a vrátí PNG. JPEG zase neumí průhlednost, prázdné místo dostane barvu karty.
        context.globalCompositeOperation = "destination-over";
        context.fillStyle = background;
        context.fillRect(0, 0, canvas.width, canvas.height);
        smallest = canvas.toDataURL("image/jpeg", quality);
      }
      if (smallest.length * 0.75 <= maxBytes) return smallest;
    }
  }
  return smallest;
}
export const CARD_BYTES = 14_000;
/** Tolik se vejde do databáze, která ještě nemá migraci card_images. */
export const CARD_BYTES_SMALL = 7_500;

/** Bílé, nebo černé písmo, podle toho, co je na barvě karty čitelnější. */
export function textOn(color: string): "#ffffff" | "#000000" {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(color.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (light + 0.05) >= (light + 0.05) / 0.05 ? "#ffffff" : "#000000";
}
