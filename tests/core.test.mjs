import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { barcode } from "./ean.mjs";
const { instance } = await WebAssembly.instantiate(
  await readFile("public/reader.wasm"),
);
const core = instance.exports;
function write(bytes) {
  new Uint8Array(core.memory.buffer, core.input_buffer(), bytes.length).set(
    bytes,
  );
  return bytes.length;
}
test("ISBN-10 with X, formatted ISBN-13, checksum and book prefixes", () => {
  for (const [raw, want] of [
    ["0-8044-2957-X", 9780804429573],
    ["0-306-40615-2", 9780306406157],
    ["978-0-593-65288-6", 9780593652886],
    ["9780593652885", 0],
    ["4006381333931", 0],
    ["9790060115615", 0],
    ["invalid", 0],
    ["", 0],
  ])
    assert.equal(
      core.normalize_isbn(write(new TextEncoder().encode(raw))),
      want,
    );
});
test("independent EAN-13 render decodes in both directions and rejects corrupted symbols", () => {
  for (const isbn of [
    "9780593652886",
    "9780375704024",
    "9781571313560",
    "9791090636071",
    "9780593652888",
    "4006381333931",
  ]) {
    const expected = core.normalize_isbn(write(new TextEncoder().encode(isbn)));
    const pixels = Uint8Array.from(
      [...barcode(isbn)].flatMap((b) => Array(3).fill(b === "1" ? 27 : 211)),
    );
    assert.equal(core.scan_line(write(pixels)), expected);
    assert.equal(core.scan_line(write(pixels.reverse())), expected);
  }
  assert.equal(core.scan_line(write(new Uint8Array(2000).fill(127))), 0);
});
test("calendar streaks across gaps, midnight grace, first day and empty history", () => {
  for (const [days, current, best] of [
    [[], 0, 0],
    [[1], 1, 1],
    [[1, 1, 0], 2, 2],
    [[1, 1, 0, 0], 0, 2],
    [[1, 1, 0, 1], 1, 2],
    [[0], 0, 0],
  ]) {
    assert.equal(core.reading_streak(write(days), 0), current);
    assert.equal(core.reading_streak(write(days), 1), best);
  }
});
test("paper mode clips exposure, preserves alpha and handles blank pages", () => {
  const samples = Uint8Array.from([
    40, 40, 40, 255, 120, 120, 120, 255, 200, 200, 200, 255,
  ]);
  const levels = core.paper_levels(write(samples));
  assert.equal(levels, (40 << 8) | 200);
  const pixel = Uint8Array.from([120, 120, 120, 172]);
  core.paper_row(write(pixel), levels);
  assert.deepEqual(
    [...new Uint8Array(core.memory.buffer, core.input_buffer(), 4)],
    [127, 127, 127, 172],
  );
  assert.equal(core.paper_levels(write(new Uint8Array(64).fill(250))), 255);
});
