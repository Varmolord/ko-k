/** Poměr stran platební i věrnostní karty podle ISO 7810. */
export const CARD_RATIO = 85.6 / 54;
/** `wide` a `tall` roztahují obrázek zvlášť na šířku a na výšku tak, jak ho člověk vidí, tedy až po otočení. */
export type Placement = { rotation: number; zoom: number; wide: number; tall: number; x: number; y: number };
export const centered: Placement = { rotation: 0, zoom: 1, wide: 1, tall: 1, x: 0, y: 0 };
export const ZOOM = { min: 0.3, max: 5 };
export const STRETCH = { min: 0.3, max: 3 };

/** Kam a jak velký obrázek nakreslit do karty. Přiblížení 1 kartu právě vyplní, posun nepustí obrázek mimo ni. */
export function place(image: { width: number; height: number }, { rotation, zoom, wide, tall, x, y }: Placement, width: number, height: number) {
  const sideways = rotation % 180 !== 0;
  const [w, h] = sideways ? [image.height, image.width] : [image.width, image.height];
  const clamp = (value: number, room: number) => Math.min(room, Math.max(-room, value)) || 0;
  const within = (value: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, value));
  const base = Math.max(width / w, height / h) * within(zoom, ZOOM);
  const [scaleX, scaleY] = [base * within(wide, STRETCH), base * within(tall, STRETCH)];
  const [roomX, roomY] = [Math.abs(w * scaleX - width) / 2, Math.abs(h * scaleY - height) / 2];
  return { scaleX, scaleY, x: clamp(x * width, roomX), y: clamp(y * height, roomY) };
}

export function drawCard(canvas: HTMLCanvasElement, image: ImageBitmap, placement: Placement, background: string) {
  const { width, height } = canvas;
  const context = canvas.getContext("2d")!;
  const { scaleX, scaleY, x, y } = place(image, placement, width, height);
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = "high";
  context.translate(width / 2 + x, height / 2 + y);
  // Nejdřív roztažení, pak otočení: šířka je tak vždycky šířka na displeji.
  context.scale(scaleX, scaleY);
  context.rotate((placement.rotation * Math.PI) / 180);
  context.drawImage(image, -image.width / 2, -image.height / 2);
}

/**
 * Obrázek karty jako data URL do dané velikosti. Peněženka se načítá s každou stránkou, proto musí být malý.
 * Překreslením zmizí i údaje o místě a zařízení z fotky.
 */
export function encodeCard(source: HTMLCanvasElement, maxBytes = CARD_BYTES): string {
  let smallest = "";
  for (const width of [560, 440, 340, 260]) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = Math.round(width / CARD_RATIO);
    const context = canvas.getContext("2d")!;
    context.imageSmoothingQuality = "high";
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.8, 0.65, 0.5]) {
      const webp = canvas.toDataURL("image/webp", quality);
      // Safari WebP zapisovat neumí a vrátí PNG.
      smallest = webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/jpeg", quality);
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
