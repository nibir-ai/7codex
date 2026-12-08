import { scanLine } from "./core";

/** Pure frame decoder shared by the main thread and the scan worker.
 *  Samples luminance rows at several offsets/angles and runs each through
 *  the WASM EAN-13 decoder. Returns the first valid ISBN found. */
export function decodePixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  photo = false,
): string {
  const scale = Math.min(1, (photo ? 1800 : 1000) / Math.max(width, height) || 1);
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  // Nearest-neighbour downscale when the source is larger than target.
  let pixels: Uint8ClampedArray = data;
  let pw = width, ph = height;
  if (scale < 1) {
    pixels = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      const sy = Math.min(height - 1, Math.floor((y + 0.5) / scale));
      for (let x = 0; x < w; x++) {
        const sx = Math.min(width - 1, Math.floor((x + 0.5) / scale));
        const si = (sy * width + sx) * 4;
        const di = (y * w + x) * 4;
        pixels[di] = data[si]; pixels[di + 1] = data[si + 1]; pixels[di + 2] = data[si + 2]; pixels[di + 3] = data[si + 3];
      }
    }
    pw = w; ph = h;
  }
  const angles = photo ? [0, Math.PI / 6, -Math.PI / 6] : [0];
  for (const angle of angles) {
    // Rotate luminance into a scratch buffer (identity when angle is 0).
    let rot: Uint8ClampedArray = pixels;
    let rw = pw, rh = ph;
    if (angle !== 0) {
      const cos = Math.cos(angle), sin = Math.sin(angle);
      rw = Math.ceil(pw * Math.abs(cos) + ph * Math.abs(sin));
      rh = Math.ceil(pw * Math.abs(sin) + ph * Math.abs(cos));
      rot = new Uint8ClampedArray(rw * rh * 4).fill(255);
      const cx = pw / 2, cy = ph / 2, ncx = rw / 2, ncy = rh / 2;
      for (let y = 0; y < rh; y++) {
        for (let x = 0; x < rw; x++) {
          const dx = x - ncx, dy = y - ncy;
          const sx = Math.round(cx + dx * cos - dy * sin);
          const sy = Math.round(cy + dx * sin + dy * cos);
          if (sx < 0 || sy < 0 || sx >= pw || sy >= ph) continue;
          const si = (sy * pw + sx) * 4;
          const di = (y * rw + x) * 4;
          rot[di] = pixels[si]; rot[di + 1] = pixels[si + 1]; rot[di + 2] = pixels[si + 2]; rot[di + 3] = 255;
        }
      }
    }
    const sampleCount = photo ? 55 : 15;
    for (const vertical of [false, true]) {
      const length = vertical ? rh : rw;
      const span = vertical ? rw : rh;
      const line = new Uint8Array(length);
      for (let i = 0; i < sampleCount; i++) {
        const row = Math.min(span - 1, Math.floor((0.5 + ((i % 2 ? 1 : -1) * Math.ceil(i / 2)) / sampleCount) * span));
        for (let j = 0; j < length; j++) {
          const k = 4 * (vertical ? j * rw + row : row * rw + j);
          line[j] = (rot[k] * 77 + rot[k + 1] * 150 + rot[k + 2] * 29) >> 8;
        }
        const result = scanLine(line);
        if (result) return result;
      }
    }
  }
  return "";
}

/** Decode from a canvas/video/image source on the main thread (fallback path). */
export function decodeFrame(
  source: CanvasImageSource,
  width: number,
  height: number,
  photo = false,
): string {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const scale = Math.min(1, (photo ? 1800 : 1000) / Math.max(width, height) || 1);
  const w = Math.round(width * scale), h = Math.round(height * scale);
  if (!w || !h) return "";
  canvas.width = w; canvas.height = h;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(source, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  return decodePixels(data, w, h, photo);
}

let worker: Worker | null = null;
let workerReady = false;
let nextId = 1;
const pending = new Map<number, (isbn: string) => void>();

function ensureWorker(): Worker | null {
  if (worker || typeof Worker === "undefined") return worker;
  try {
    worker = new Worker(new URL("./scanWorker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<{ id?: number; isbn?: string; ready?: boolean }>) => {
      const msg = e.data;
      if (msg.ready) { workerReady = true; return; }
      if (typeof msg.id === "number") {
        const done = pending.get(msg.id);
        pending.delete(msg.id);
        done?.(msg.isbn || "");
      }
    };
    worker.onerror = () => { worker = null; workerReady = false; };
  } catch { worker = null; }
  return worker;
}

/** Try the worker first; fall back to synchronous main-thread decoding when
 *  workers are unavailable, fail to start, or the frame is tiny. */
export async function decodeAsync(
  source: CanvasImageSource,
  width: number,
  height: number,
  photo = false,
): Promise<string> {
  const w = ensureWorker();
  // Small/live frames decode fine on the main thread; photos benefit most.
  if (!w || !photo) return decodeFrame(source, width, height, photo);
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    const scale = Math.min(1, 1800 / Math.max(width, height) || 1);
    const cw = Math.round(width * scale), ch = Math.round(height * scale);
    canvas.width = cw; canvas.height = ch;
    ctx.drawImage(source, 0, 0, cw, ch);
    const bitmap = await createImageBitmap(canvas);
    const id = nextId++;
    const result = await new Promise<string>((resolve) => {
      pending.set(id, resolve);
      w.postMessage({ id, bitmap, width: cw, height: ch, photo }, [bitmap as unknown as Transferable]);
      setTimeout(() => { if (pending.has(id)) { pending.delete(id); resolve(""); } }, 8000);
    });
    bitmap.close?.();
    return result || decodeFrame(source, width, height, photo);
  } catch {
    return decodeFrame(source, width, height, photo);
  }
}
