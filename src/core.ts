interface ReaderCore {
  recommendation_input(len: number): number;
  recommendation_output(): number;
  recommend(operation: number): number;
  paper_levels(len: number): number;
  paper_row(len: number, levels: number): void;
  memory: WebAssembly.Memory;
  input_buffer(): number;
  scan_line(len: number): number;
  normalize_isbn(len: number): number;
  reading_streak(len: number, longest: number): number;
}
let core: ReaderCore;
export function enhancePage(image: ImageData) {
  const pixels = new Uint8Array(
    image.data.buffer,
    image.data.byteOffset,
    image.data.byteLength,
  );
  const sampleCount = Math.min(2048, pixels.length / 4);
  const sample = new Uint8Array(sampleCount * 4);
  for (let i = 0; i < sampleCount; i++) {
    const offset = 4 * Math.floor((i * (pixels.length / 4)) / sampleCount);
    sample.set(pixels.subarray(offset, offset + 4), i * 4);
  }
  const levels = core.paper_levels(input(sample));
  for (let offset = 0; offset < pixels.length; offset += 8192) {
    const chunk = pixels.subarray(offset, offset + 8192);
    core.paper_row(input(chunk), levels);
    chunk.set(
      new Uint8Array(core.memory.buffer, core.input_buffer(), chunk.length),
    );
  }
}
export async function loadCore(bytes?: BufferSource) {
  if (!bytes) {
    const response = await fetch("/reader.wasm");
    if (!response.ok) throw new Error("The reading engine could not load.");
    bytes = await response.arrayBuffer();
  }
  const { instance } = await WebAssembly.instantiate(bytes);
  core = instance.exports as unknown as ReaderCore;
}
const encoder = new TextEncoder(), decoder = new TextDecoder();
export function recommendation<T>(operation: number, request: object): T {
  const input = encoder.encode(JSON.stringify(request));
  const ptr = core.recommendation_input(input.length);
  new Uint8Array(core.memory.buffer, ptr, input.length).set(input);
  const size = core.recommend(operation);
  if (!size) throw Error("The reading engine couldn’t interpret this recommendation.");
  return JSON.parse(decoder.decode(new Uint8Array(core.memory.buffer, core.recommendation_output(), size))) as T;
}
function input(data: Uint8Array) {
  if (data.length > 8192) throw new Error("Input is too long.");
  new Uint8Array(core.memory.buffer, core.input_buffer(), data.length).set(
    data,
  );
  return data.length;
}
export function isbn(text: string) {
  return String(
    core.normalize_isbn(input(new TextEncoder().encode(text))) || "",
  );
}
export function scanLine(line: Uint8Array) {
  return String(core.scan_line(input(line)) || "");
}
export function streak(
  activity: Record<string, string[]>,
  today: string,
  longest = false,
) {
  const dates = Object.keys(activity)
    .filter((key) => key <= today && activity[key].length)
    .sort();
  if (!dates.length) return 0;
  const toDay = (key: string) => Date.parse(key + "T00:00:00Z") / 86400000;
  const last = toDay(today),
    first = toDay(dates[0]);
  // Evaluate long histories in contiguous runs without allocating decades of empty days.
  if (last - first >= 8192) {
    let best = 1,
      run = 0,
      previous = -Infinity;
    for (const key of dates) {
      const day = toDay(key);
      run = day === previous + 1 ? run + 1 : 1;
      best = Math.max(best, run);
      previous = day;
    }
    return longest ? best : last - previous <= 1 ? run : 0;
  }
  const flags = new Uint8Array(last - first + 1);
  for (const key of dates) flags[toDay(key) - first] = 1;
  return core.reading_streak(input(flags), Number(longest));
}
