export type Dict = Record<string, unknown>;
export const record = (value: unknown): Dict =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Dict
    : {};
export const list = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [];
export const str = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";
export const uuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

const digits = "٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹०१२३४५६७८९০১২৩৪৫৬৭৮৯０１２３４５６７８９";
const checkDigit = (stem: string): number =>
  (10 -
    [...stem].reduce(
        (sum, char, index) => sum + Number(char) * (index % 2 ? 3 : 1),
        0,
      ) % 10) % 10;
export function isbn(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 64) return null;
  const normalized = [...value].map((char) =>
    digits.includes(char) ? String(digits.indexOf(char) % 10) : char
  )
    .join("").replace(/[\s-]/gu, "").toUpperCase();
  if (/^[0-9]{9}[0-9X]$/.test(normalized)) {
    const sum = [...normalized].reduce(
      (total, char, i) => total + (10 - i) * (char === "X" ? 10 : Number(char)),
      0,
    );
    if (sum % 11 !== 0) return null;
    const stem = "978" + normalized.slice(0, 9);
    return stem + checkDigit(stem);
  }
  return /^97[89][0-9]{10}$/.test(normalized) &&
      !normalized.startsWith("9790") &&
      checkDigit(normalized.slice(0, 12)) === Number(normalized[12])
    ? normalized
    : null;
}

export function https(value: unknown): URL | null {
  try {
    const url = new URL(str(value));
    if (
      url.protocol !== "https:" || url.username || url.password || url.port ||
      !url.hostname.includes(".") ||
      /^\d+(\.\d+)+$/.test(url.hostname) ||
      /\.(local|localhost|internal)$/.test(url.hostname)
    ) return null;
    return url;
  } catch {
    return null;
  }
}

export async function digest(value: string): Promise<string> {
  const hash = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
  );
  return [...hash].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export type Book = {
  isbn: string;
  editionStatus?: "CONFLICT" | "CONFIRMED" | "UNCONFIRMED";
  title?: string;
  author?: string;
  cover?: string;
  language?: string;
  publisher?: string;
  genre?: string;
  publishedDate?: string;
  pageCount?: number;
  source?: string;
  summary?: string;
  notice?: string;
};


export class ServiceError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

export async function fetchLimited(
  url: URL,
  signal: AbortSignal,
  init: RequestInit = {},
  limit = 1_000_000,
): Promise<string> {
  const response = await fetch(url, { ...init, redirect: "error", signal });
  if (!response.ok || !response.body) {
    throw new Error("Upstream request failed");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > limit) throw new Error("Provider response exceeded limit");
      text += decoder.decode(chunk.value, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    await reader.cancel().catch(() => {});
  }
}

