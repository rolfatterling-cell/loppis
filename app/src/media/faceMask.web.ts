// Automatisk ansiktsmaskning i webbläsaren (avsnitt 9). Originalbilden lämnar
// aldrig enheten: varje bildruta och varje uppladdat foto maskas här innan det
// skickas. Om detektorn inte kan laddas eller fallerar hålls bilden tillbaka (MASK-03).
// Detektering lokaliserar bara ansikten, ingen identifiering görs (MASK-04).
export interface MaskRect { x: number; y: number; w: number; h: number } // andelar 0..1

let detectorPromise: Promise<any> | null = null;

export function loadDetector(): Promise<any> {
  if (!detectorPromise) {
    detectorPromise = (async () => {
      const base = (globalThis as any).location?.origin ?? '';
      // Laddas vid körning från appens egna statiska filer (public/mediapipe), inte via bundlern
      const dynImport = new Function('u', 'return import(u)') as (u: string) => Promise<any>;
      const vision: any = await dynImport(base + '/mediapipe/vision_bundle.mjs');
      const fileset = await vision.FilesetResolver.forVisionTasks(base + '/mediapipe/wasm');
      return vision.FaceDetector.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: base + '/mediapipe/face_detector.tflite', delegate: 'CPU' },
        runningMode: 'IMAGE',
        minDetectionConfidence: 0.35, // lågt tröskelvärde: hellre en mask för mycket än ett omaskat ansikte
      });
    })();
    detectorPromise.catch(() => { detectorPromise = null; });
  }
  return detectorPromise;
}

const TILE_MIN_SCORE = 0.6;

type Box = { x: number; y: number; w: number; h: number };

/**
 * Hittar ansikten i flera skalor. Detektorn är tränad på ansikten nära kameran,
 * så bilden delas också upp i överlappande rutor (2x2, 3x3 …) för att hitta små
 * ansikten längre bort i rummet.
 */
function detectFaces(detector: any, canvas: HTMLCanvasElement, grids: number[]): Box[] {
  const W = canvas.width, H = canvas.height;
  const boxes: Box[] = [];
  const tile = document.createElement('canvas');
  for (const n of grids) {
    if (n === 1) {
      for (const d of detector.detect(canvas).detections ?? []) {
        const b = d.boundingBox; if (b) boxes.push({ x: b.originX, y: b.originY, w: b.width, h: b.height });
      }
      continue;
    }
    const tw = W / n, th = H / n, ox = tw * 0.25, oy = th * 0.25; // 25 % överlapp
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const sx = Math.max(0, i * tw - ox), sy = Math.max(0, j * th - oy);
      const sw = Math.min(W - sx, tw + 2 * ox), sh = Math.min(H - sy, th + 2 * oy);
      const scale = Math.min(2, 640 / Math.max(sw, sh)); // förstora små rutor
      tile.width = Math.round(sw * scale); tile.height = Math.round(sh * scale);
      tile.getContext('2d')!.drawImage(canvas, sx, sy, sw, sh, 0, 0, tile.width, tile.height);
      for (const d of detector.detect(tile).detections ?? []) {
        const b = d.boundingBox; if (!b) continue;
        if ((d.categories?.[0]?.score ?? 1) < TILE_MIN_SCORE) continue; // färre felträffar på varor
        boxes.push({ x: sx + b.originX / scale, y: sy + b.originY / scale, w: b.width / scale, h: b.height / scale });
      }
    }
  }
  return boxes;
}

/** Maskar ansikten och extra manuella masker direkt i canvasen. Kastar fel om maskningen inte kan garanteras. */
export async function maskCanvas(canvas: HTMLCanvasElement, extra: MaskRect[] = [], grids: number[] = [1, 2, 3]): Promise<{ faces: number }> {
  const detector = await loadDetector();
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width, H = canvas.height;
  const boxes = detectFaces(detector, canvas, grids);
  ctx.fillStyle = '#3a3a3a';
  for (const b of boxes) {
    // Generös marginal så att hela ansiktet täcks även i profil (MASK-01)
    const mx = b.w * 0.45, my = b.h * 0.6;
    roundRect(ctx, b.x - mx, b.y - my, b.w + 2 * mx, b.h + 1.6 * my, Math.min(b.w, b.h) * 0.4);
  }
  for (const r of extra) roundRect(ctx, r.x * W, r.y * H, r.w * W, r.h * H, 8);
  return { faces: countDistinct(boxes) };
}

function countDistinct(boxes: Box[]): number {
  const kept: Box[] = [];
  for (const b of boxes) {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    if (!kept.some((k) => Math.abs(k.x + k.w / 2 - cx) < k.w && Math.abs(k.y + k.h / 2 - cy) < k.h)) kept.push(b);
  }
  return kept.length;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
}

/** Läser en bild-URL (data/blob), skalar ner, maskar och returnerar maskad JPEG. */
export async function maskImageUri(uri: string, extra: MaskRect[] = [], maxSide = 1400): Promise<{ uri: string; width: number; height: number; faces: number }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.crossOrigin = 'anonymous';
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error('Kunde inte läsa bilden.'));
    i.src = uri;
  });
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * scale);
  c.height = Math.round(img.naturalHeight * scale);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  const { faces } = await maskCanvas(c, extra, [1, 2, 3, 4]);
  return { uri: c.toDataURL('image/jpeg', 0.82), width: c.width, height: c.height, faces };
}

export const maskingSupported = true;
