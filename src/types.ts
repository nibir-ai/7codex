import { androidReader, ReaderDevice } from "./native";
export interface Book {
  isbn: string;
  title: string;
  author: string;
  summary: string;
  genre?: string;
  cover?: string;
  source?: string;
  totalPages?: number;
}
export type Status = "Unread" | "Reading" | "Finished";
export interface Entry extends Book {
  currentPage?: number;
  reason?: string;
  lastReadAt?: number;
  owned: boolean;
  status: Status;
  want: boolean;
  priority: number;
  added: number;
  /** 0.5–5 in half steps; undefined = unrated. */
  rating?: number;
  tags?: string[];
  location?: string;
  /** Lending: who currently holds a book borrowed from someone else... */
  borrowedFrom?: string;
  borrowedAt?: number;
  /** ...or who an owned book is lent to, with an optional return date (epoch ms). */
  lentTo?: string;
  lentAt?: number;
  dueBackAt?: number;
}
export interface Note {
  id: string;
  isbn: string;
  text: string;
  photo?: string;
  created: number;
  edited?: number;
  page?: number;
}
export type Accent = "iris" | "citrus" | "coral" | "mint";
/** Local taste seed collected during onboarding. Stored only inside the
 *  library (device blob / synced preference rows); every recommendation is
 *  computed on-device — the server never sees taste data or computes matches. */
export interface TasteProfile {
  genres: string[];
  pace: "slow" | "mixed" | "fast";
  mood: "comfort" | "challenge" | "adventure" | "knowledge";
  authors: string[];
  avoid: string[];
  completedAt: number;
}
export interface Preferences { goal: number; accent: Accent; motion: boolean; haptics: boolean; market: string }
export const defaults: Preferences = { goal: 3, accent: "iris", motion: true, haptics: true, market: "IN" };
export interface Library {
  preferences?: Preferences;
  readerName?: string;
  /** Onboarding taste seed; local-only intelligence input (see TasteProfile). */
  taste?: TasteProfile;
  books: Entry[];
  notes: Note[];
  activity: Record<string, string[]>;
}
export const emptyLibrary = (): Library => ({
  books: [],
  notes: [],
  activity: {},
});
export const dateKey = (date = new Date()) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
export function daysBack(count: number, today = new Date()) {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - count + i + 1,
      12,
    );
    return { key: dateKey(d), date: d };
  });
}
let lastFeedback = -Infinity;
export function haptic() {
  if (document.documentElement.dataset.haptics === "off") return;
  const now = performance.now();
  if (now - lastFeedback < 350) return;
  lastFeedback = now;
  if (androidReader) void ReaderDevice.tick().catch(() => {});
  else navigator.vibrate?.(5);
}
export const message = (e: unknown) =>
  e instanceof Error
    ? e.message
    : "Something interrupted this action. Try again.";
