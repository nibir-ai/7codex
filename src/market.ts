/** Google Books market = a 2-letter country code used for regional
 *  availability/covers. Stored as a preference; validated everywhere it
 *  crosses a trust boundary. */
export function sanitizeMarket(value: unknown): string {
  return typeof value === "string" && /^[A-Za-z]{2}$/.test(value)
    ? value.toUpperCase()
    : "IN";
}
export const MARKETS = [
  ["IN", "India"],
  ["US", "United States"],
  ["GB", "United Kingdom"],
  ["CA", "Canada"],
  ["AU", "Australia"],
  ["DE", "Germany"],
  ["FR", "France"],
  ["ES", "Spain"],
  ["BR", "Brazil"],
  ["JP", "Japan"],
] as const;
