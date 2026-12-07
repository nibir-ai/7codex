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
  reaction?: "liked" | "disliked";
  reactionAt?: number;
  currentPage?: number;
  reason?: string;
  lastReadAt?: number;
  owned: boolean;
  status: Status;
  want: boolean;
  priority: number;
  added: number;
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
export interface Preferences { goal: number; accent: Accent; motion: boolean; haptics: boolean }
export const defaults: Preferences = { goal: 3, accent: "iris", motion: true, haptics: true };
export interface Library {
  preferences?: Preferences;
  readerName?: string;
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
