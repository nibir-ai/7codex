import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { BookOpen, Check } from "lucide-react";
import { Dialog } from "./UI";
import { guideTransition, renderScreen } from "./screenHost";

export enum GuideStep {
  Hidden,
  Welcome,
  Library,
  Discover,
  Save,
  Close,
  Wishlist,
  Activity,
  Notebook,
  Celebrate,
}
export enum GuideEvent {
  Dismiss,
  Start,
  Library,
  Discover,
  Saved,
  Closed,
  Wishlist,
  Activity,
  PassSave,
  Notebook,
  Replay,
}
const storageKey = "7codex.reader-tour.v1";

function initialStep(): GuideStep {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === "done" || saved === "skipped") return GuideStep.Hidden;
    if (saved !== null) {
      const step = Number(saved);
      if (step === GuideStep.Save) return GuideStep.Discover;
      if (step === GuideStep.Close) return GuideStep.Wishlist;
      if (Number.isInteger(step) && step >= GuideStep.Welcome && step <= GuideStep.Notebook) return step;
    }
    // Capture an installation before account setup or an OAuth redirect completes.
    if (localStorage.getItem("7codex.intro") === "done") return GuideStep.Hidden;
    localStorage.setItem(storageKey, String(GuideStep.Welcome));
  } catch {
    /* In-memory progress still works if storage is unavailable. */
  }
  return GuideStep.Welcome;
}

export function useReaderTour() {
  const [step, setStep] = useState(initialStep);
  const current = useRef(step);
  const send = useCallback((event: GuideEvent) => {
    const previous = current.current;
    const next: GuideStep = guideTransition(previous, event);
    if (next === previous) return;
    current.current = next;
    setStep(next);
    const terminal = previous === GuideStep.Celebrate || next === GuideStep.Celebrate;
    const saved = terminal ? "done" : next === GuideStep.Hidden ? "skipped" : String(next);
    try {
      localStorage.setItem(storageKey, saved);
    } catch {
      /* Keep the session usable. */
    }
  }, []);
  return { step, send };
}

const targets: Partial<Record<GuideStep, string>> = {
  [GuideStep.Library]: '[data-guide-nav="library"]',
  [GuideStep.Discover]: ".for-you-link",
  [GuideStep.Save]: "dialog[open] .wishlist-pick",
  [GuideStep.Close]: "dialog[open] .close",
  [GuideStep.Wishlist]: '[data-guide-filter="Wishlist"]',
  [GuideStep.Activity]: '[data-guide-nav="activity"]',
  [GuideStep.Notebook]: '[data-guide-nav="notebook"]',
};
type Box = { left: number; top: number; width: number; height: number };
type Anchor = { step: GuideStep; element: HTMLElement | null; box: Box; viewport: Box; cardHeight: number };
const emptyBox: Box = { left: 0, top: 0, width: 0, height: 0 };
const sameBox = (a: Box, b: Box) =>
  a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height;
function viewport(): Box {
  const v = window.visualViewport;
  return {
    left: v?.offsetLeft ?? 0,
    top: v?.offsetTop ?? 0,
    width: v?.width ?? innerWidth,
    height: v?.height ?? innerHeight,
  };
}
function visibleTarget(selector: string) {
  return (
    Array.from(document.querySelectorAll<HTMLElement>(selector)).find(
      (el) => el.getClientRects().length && getComputedStyle(el).visibility !== "hidden",
    ) ?? null
  );
}
const pieces = Array.from({ length: 30 }, (_, i) => {
  const angle = Math.PI * (0.08 + ((i % 15) / 14) * 0.84),
    distance = 76 + ((i * 37) % 80);
  return {
    index: i,
    style: {
      "--dx": Math.round(Math.cos(angle) * distance) + "px",
      "--dy": -Math.round(Math.sin(angle) * distance) + "px",
      "--turn": (i % 2 ? 1 : -1) * (75 + ((i * 29) % 195)) + "deg",
      "--delay": ((i * 17) % 140) + "ms",
      backgroundColor: ["var(--accent)", "#e3c68f", "#8cc5af", "#e69f9b"][i % 4],
    } as CSSProperties,
  };
});

export function ReaderTour({
  step,
  send,
  motion,
}: {
  step: GuideStep;
  send: (event: GuideEvent) => void;
  motion: boolean;
}) {
  const card = useRef<HTMLElement>(null),
    layer = useRef<HTMLDivElement>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const selector = targets[step];
  const current = anchor?.step === step ? anchor : null;
  const host =
    current?.element?.closest("dialog[open]") ??
    document.querySelector("dialog[open]:not(.guide-dialog)") ??
    document.body;

  useLayoutEffect(() => {
    if (!selector) return;
    let frame = 0,
      observed: HTMLElement | null = null,
      described: string | null = null;
    const resize = new ResizeObserver(schedule);
    function release() {
      if (!observed) return;
      resize.unobserve(observed);
      if (described === null) observed.removeAttribute("aria-describedby");
      else observed.setAttribute("aria-describedby", described);
    }
    function measure() {
      const element = visibleTarget(selector!);
      const v = viewport();
      if (observed !== element) {
        release();
        observed = element;
        if (element) {
          resize.observe(element);
          described = element.getAttribute("aria-describedby");
          element.setAttribute(
            "aria-describedby",
            [described, "guide-instruction"].filter(Boolean).join(" "),
          );
          const r = element.getBoundingClientRect();
          if (r.top < v.top || r.bottom > v.top + v.height || r.left < v.left || r.right > v.left + v.width) {
            element.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
          }
          element.focus({ preventScroll: true });
        }
      }
      const r = element?.getBoundingClientRect();
      const box = r ? { left: r.left, top: r.top, width: r.width, height: r.height } : emptyBox;
      const cardHeight = card.current?.offsetHeight || 175;
      setAnchor((old) =>
        old?.step === step &&
        old.element === element &&
        sameBox(old.box, box) &&
        sameBox(old.viewport, v) &&
        old.cardHeight === cardHeight
          ? old
          : { step, element, box, viewport: v, cardHeight },
      );
    }
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    }
    const mutations = new MutationObserver((changes) => {
      if (changes.some((change) => !(change.target as Element).closest?.(".guide-layer"))) schedule();
    });
    mutations.observe(document.body, { childList: true, subtree: true });
    if (card.current) resize.observe(card.current);
    window.addEventListener("resize", schedule);
    document.addEventListener("scroll", schedule, true);
    window.visualViewport?.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("scroll", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      mutations.disconnect();
      release();
      resize.disconnect();
      window.removeEventListener("resize", schedule);
      document.removeEventListener("scroll", schedule, true);
      window.visualViewport?.removeEventListener("resize", schedule);
      window.visualViewport?.removeEventListener("scroll", schedule);
    };
  }, [selector, step, host]);

  useLayoutEffect(() => {
    const overlay = layer.current;
    if (!selector || !overlay) return;
    overlay.showPopover?.();
    function key(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        send(GuideEvent.Dismiss);
        return;
      }
      if (event.key !== "Tab") return;
      const target = visibleTarget(selector!);
      const controls = [
        target,
        ...(card.current?.querySelectorAll<HTMLButtonElement>("button") ?? []),
      ].filter((b): b is HTMLElement => !!b && !b.matches(":disabled"));
      if (!controls.length) return;
      event.preventDefault();
      const i = controls.indexOf(document.activeElement as HTMLElement);
      controls[(i + (event.shiftKey ? -1 : 1) + controls.length) % controls.length].focus({
        preventScroll: true,
      });
    }
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("keydown", key, true);
      overlay.hidePopover?.();
    };
  }, [selector, host, send]);

  const dismiss = () => send(GuideEvent.Dismiss);
  if (step === GuideStep.Hidden) return null;
  if (step === GuideStep.Welcome || step === GuideStep.Celebrate) {
    const complete = step === GuideStep.Celebrate;
    return renderScreen("guide_intro", {
      dialog: Dialog,
      book: BookOpen,
      check: Check,
      complete,
      motion: motion && !matchMedia("(prefers-reduced-motion: reduce)").matches,
      pieces,
      dismiss,
      primary: complete ? dismiss : () => send(GuideEvent.Start),
    });
  }
  const v = current?.viewport ?? viewport(),
    r = current?.box ?? emptyBox;
  const right = v.left + v.width,
    bottom = v.top + v.height;
  const left = Math.max(v.left, r.left - 5),
    top = Math.max(v.top, r.top - 5);
  const end = Math.min(right, r.left + r.width + 5),
    base = Math.min(bottom, r.top + r.height + 5);
  const height = current?.cardHeight ?? 175,
    width = Math.min(338, v.width - 24);
  const below = bottom - base >= height + 20;
  const y = current?.element ? (below ? base + 12 : top - height - 12) : v.top + (v.height - height) / 2;
  const position = {
    width,
    left: Math.max(v.left + 12, Math.min(right - width - 12, r.left + r.width / 2 - width / 2)),
    top: Math.max(v.top + 8, Math.min(bottom - height - 8, y)),
  };
  const target = current?.element && {
    ring: { left, top, width: Math.max(0, end - left), height: Math.max(0, base - top) },
    shields: [
      { id: "above", style: { top: v.top, left: v.left, width: v.width, height: Math.max(0, top - v.top) } },
      { id: "below", style: { top: base, left: v.left, width: v.width, height: Math.max(0, bottom - base) } },
      {
        id: "left",
        style: { top, left: v.left, width: Math.max(0, left - v.left), height: Math.max(0, base - top) },
      },
      {
        id: "right",
        style: { top, left: end, width: Math.max(0, right - end), height: Math.max(0, base - top) },
      },
    ],
  };
  return createPortal(
    renderScreen("guide_prompt", {
      step,
      target,
      position,
      layerRef: layer,
      cardRef: card,
      dismiss,
      pass: () => send(GuideEvent.PassSave),
    }),
    host,
  );
}
