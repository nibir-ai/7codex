/// <reference lib="webworker" />
// Barcode decode worker: loads its own copy of the WASM core (module state
// does not cross threads) and decodes transferred ImageBitmaps off the
// main thread. Falls back silently if WASM is unavailable.
interface Core {
  scan_line(len: number): number;
  memory: WebAssembly.Memory;
  input_buffer(): number;
}
let core: Core | null = null;
let loadPromise: Promise<boolean> | null = null;

function input(data: Uint8Array): number {
  if (!core) throw new Error("core not loaded");
  if (data.length > 8192) throw new Error("Input is too long.");
  new Uint8Array(core.memory.buffer, core.input_buffer(), data.length).set(data);
  return data.length;
}
function scanLine(line: Uint8Array): string {
  if (!core) return "";
  return String(core.scan_line(input(line)) || "");
}

function loadCore(): Promise<boolean> {
  if (!loadPromise) {
    loadPromise = (async () => {
      try {
        const response = await fetch("/reader.wasm");
        if (!response.ok) return false;
        const { instance } = await WebAssembly.instantiate(await response.arrayBuffer());
        core = instance.exports as unknown as Core;
        return true;
      } catch { return false; }
    })();
  }
  return loadPromise;
}

function decodePixels(data: Uint8ClampedArray, width: number, height: number, photo: boolean): string {
  const scale = Math.min(1, (photo ? 1800 : 1000) / Math.max(width, height) || 1);
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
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

const ctx = self as unknown as {
  onmessage: ((e: MessageEvent) => void) | null;
  postMessage: (msg: unknown) => void;
};
ctx.onmessage = async (e: MessageEvent<{ id: number; bitmap: ImageBitmap; width: number; height: number; photo: boolean }>) => {
  const { id, bitmap, width, height, photo } = e.data;
  let isbn = "";
  const ok = await loadCore();
  if (ok && core) {
    try {
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const c = canvas.getContext("2d")!;
      c.drawImage(bitmap, 0, 0);
      const { data } = c.getImageData(0, 0, bitmap.width, bitmap.height);
      isbn = decodePixels(data, width, height, photo);
    } catch { isbn = ""; }
  }
  try { bitmap.close(); } catch { /* already closed */ }
  ctx.postMessage({ id, isbn });
};
loadCore().then(() => ctx.postMessage({ ready: true }));
