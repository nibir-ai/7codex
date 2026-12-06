// Independent EAN-13 bit patterns for optical test fixtures.
const L = [
  "0001101",
  "0011001",
  "0010011",
  "0111101",
  "0100011",
  "0110001",
  "0101111",
  "0111011",
  "0110111",
  "0001011",
];
const parity = [
  "LLLLLL",
  "LLGLGG",
  "LLGGLG",
  "LLGGGL",
  "LGLLGG",
  "LGGLLG",
  "LGGGLL",
  "LGLGLG",
  "LGLGGL",
  "LGGLGL",
];
const inverse = (s) => s.replace(/[01]/g, (b) => (b === "0" ? "1" : "0"));
export function barcode(digits) {
  const code = [...digits].map(Number);
  const left = code
    .slice(1, 7)
    .map((d, i) =>
      parity[code[0]][i] === "L" ? L[d] : inverse([...L[d]].reverse().join("")),
    )
    .join("");
  return (
    "0".repeat(12) +
    "101" +
    left +
    "01010" +
    code
      .slice(7)
      .map((d) => inverse(L[d]))
      .join("") +
    "101" +
    "0".repeat(12)
  );
}
