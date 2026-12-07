import { renderScreen } from "./screenHost";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, Rotate3d, ScanLine, SlidersHorizontal, UserRound } from "lucide-react";
import { AuthForm, type AccountMode } from "./Auth";
import { Brand, Dial, Mark, Swatches, colors } from "./Identity";
import { type Preferences } from "./types";
import type { Session } from "./storage";

const chapter = ["Welcome", "Reading goal", "Account"];
export const spring = { type: "spring", stiffness: 365, damping: 32 } as const;

// A six-faced paperback with a printed spine, leaf edges and an independently
// lit jacket. Turning it exposes the actual EAN-13 for this edition.
function Edition({ reduced }: { reduced: boolean }) {
  const [back, B] = useState(false),
    [tilt, T] = useState({ x: 0, y: 0 }),
    start = useRef<number | null>(null);
  const turn = () => {
    B((v) => !v);
  };
  return renderScreen("onboarding_edition", {
    bookSceneOnPointerMove: ((e) => {
      if (reduced || e.pointerType !== "mouse") return;
      const r = e.currentTarget.getBoundingClientRect();
      T({ x: ((e.clientX - r.left) / r.width - 0.5) * 12, y: ((e.clientY - r.top) / r.height - 0.5) * 8 });
    }) satisfies NonNullable<React.ComponentProps<"div">["onPointerMove"]>,
    bookSceneOnPointerLeave: () => T({ x: 0, y: 0 }),
    bookSceneOnPointerDown: ((e) => {
      start.current = e.clientX;
    }) satisfies NonNullable<React.ComponentProps<"div">["onPointerDown"]>,
    bookSceneOnPointerUp: ((e) => {
      if (start.current !== null && Math.abs(e.clientX - start.current) > 30) turn();
      start.current = null;
    }) satisfies NonNullable<React.ComponentProps<"div">["onPointerUp"]>,
    motionDiv: motion.div,
    paperbackAnimate: {
      rotateX: reduced ? 0 : 8 - tilt.y,
      rotateY: (back ? 158 : -26) + (reduced ? 0 : tilt.x),
      rotateZ: back ? -5 : 7,
    },
    paperbackTransition: reduced
      ? { duration: 0 }
      : { type: "spring", stiffness: 105, damping: 19, mass: 1.1 },
    imgAlt: back ? "" : "Dune by Frank Herbert",
    whenBack: back && {},
    turn,
    turnBookAriaLabel: back ? "Show book cover" : "Turn book to see ISBN",
    rotate3d: Rotate3d,
    turnBookText: back ? "Show cover" : "Turn book",
  });
}
function Rhythm({ prefs }: { prefs: Preferences }) {
  return renderScreen("onboarding_rhythm", {
    dial: Dial,
    prefsGoal: prefs.goal,
    dialAccent: colors[prefs.accent],
    dialReduce: !prefs.motion,
    motionB: motion.b,
    motionBInitial: { y: 7, opacity: 0.2 },
    motionBAnimate: { y: 0, opacity: 1 },
    rowsArray: Array.from({ length: 7 }, (_, i) => ({
      motionI: motion.i,
      i,
      motionIAnimate: {
        backgroundColor: i < prefs.goal ? colors[prefs.accent] : "#3b3a40",
        scaleY: i < prefs.goal ? 1 : 0.65,
      },
    })),
  });
}
export function Onboarding({
  returning,
  recovery = false,
  replay = false,
  prefs,
  update,
  deviceDone,
  finishReplay,
  onBackRef,
}: {
  returning: boolean;
  recovery?: boolean;
  replay?: boolean;
  prefs: Preferences;
  update: (p: Preferences) => void;
  deviceDone: (s: Session) => Promise<void>;
  finishReplay?: () => void;
  onBackRef: (fn: () => boolean) => void;
}) {
  const [step, S] = useState(replay ? 1 : returning || recovery ? 2 : 0),
    [direction, D] = useState(1),
    [mode, M] = useState<AccountMode>(recovery ? "recovery" : returning ? "login" : "signup");
  useEffect(() => {
    if (recovery) {
      S(2);
      M("recovery");
    }
  }, [recovery]);
  const reduced = !!useReducedMotion() || !prefs.motion;
  const [customizing, customize] = useState(replay);
  const steps = recovery ? [2] : replay ? [0, 1] : customizing ? [0, 1, 2] : [0, 2];
  const position = steps.indexOf(step) + 1;
  const go = (n: number) => {
    if (n === 1) customize(true);
    D(n >= step ? 1 : -1);
    S(n);
  };
  const back = () => {
    if (recovery) return false;
    if (position > 1) {
      go(steps[position - 2]);
      return true;
    }
    if (replay) {
      finishReplay?.();
      return true;
    }
    return false;
  };
  onBackRef(back);
  const touch = useRef<{ x: number; y: number } | null>(null),
    canSwipe = step < 2;
  return renderScreen("onboarding", {
    firstRunStyle: { "--accent": colors[prefs.accent] } as CSSProperties,
    brand: Brand,
    ifReplay: replay
      ? [true, { finishReplay, check: Check }]
      : [
          false,
          {
            ifStep2:
              step !== 2
                ? [
                    true,
                    {
                      entryLoginOnClick: () => {
                        M("login");
                        go(2);
                      },
                    },
                  ]
                : [
                    false,
                    {
                      whenRecovery: !recovery && {
                        entryLoginOnClick: () => {
                          M("signup");
                          go(0);
                        },
                      },
                    },
                  ],
          },
        ],
    divClassName: "entry-layout step-" + step,
    divOnTouchStart: ((e) => {
      if ((e.target as HTMLElement).closest("button,input,.book-scene")) return;
      touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }) satisfies NonNullable<React.ComponentProps<"div">["onTouchStart"]>,
    divOnTouchEnd: ((e) => {
      const t = touch.current;
      touch.current = null;
      if (!t || !canSwipe) return;
      const dx = e.changedTouches[0].clientX - t.x,
        dy = e.changedTouches[0].clientY - t.y;
      if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 2) {
        if (dx < 0 && step < 1) go(step + 1);
        if (dx > 0 && step > 0) go(step - 1);
      }
    }) satisfies NonNullable<React.ComponentProps<"div">["onTouchEnd"]>,
    entryProgressAriaLabel: "Setup step " + position + " of " + steps.length,
    rowsSteps: steps.map((i) => ({ spanClassName: i <= step ? "on" : "", i })),
    smallText: String(position).padStart(2, "0"),
    smallText2: String(steps.length).padStart(2, "0"),
    animatePresence: AnimatePresence,
    motionDiv: motion.div,
    motionDivKey: step === 2 ? "account" : step,
    motionDivInitial: reduced ? false : { opacity: 0, x: direction * 25 },
    motionDivAnimate: { opacity: 1, x: 0 },
    motionDivExit: reduced ? {} : { opacity: 0, x: -direction * 18 },
    motionDivTransition: { duration: reduced ? 0 : 0.25 },
    ifStep0:
      step === 0
        ? [
            true,
            {
              primaryAdvanceOnClick: () => go(replay ? 1 : 2),
              primaryAdvanceText: replay ? "Set reading goal" : "Get started",
              whenReplay: !replay && { textButtonOnClick: () => go(1) },
            },
          ]
        : [
            false,
            {
              ifStep1:
                step === 1
                  ? [
                      true,
                      {
                        rowsArray: Array.from({ length: 7 }, (_, i) => ({
                          i,
                          buttonAriaLabel: i + 1 + " days per week",
                          buttonAriaPressed: prefs.goal === i + 1,
                          buttonOnClick: () => {
                            update({ ...prefs, goal: i + 1 });
                          },
                          buttonText: i + 1,
                        })),
                        swatches: Swatches,
                        prefsAccent: prefs.accent,
                        swatchesChange: ((accent) => update({ ...prefs, accent })) satisfies NonNullable<
                          React.ComponentProps<typeof Swatches>["change"]
                        >,
                        roundOnClick: () => go(0),
                        primaryAdvanceOnClick: () => (replay ? finishReplay?.() : go(2)),
                        primaryAdvanceText: replay ? "Save preferences" : "Continue",
                      },
                    ]
                  : [
                      false,
                      {
                        authForm: AuthForm,
                        mode,
                        m: M,
                        deviceDone,
                        authFormRecovered: () => {
                          sessionStorage.removeItem("7codex.recovery");
                          location.replace("/");
                        },
                      },
                    ],
            },
          ],
    step,
    stageInnerInitial: reduced ? false : { opacity: 0, scale: 0.94, y: 12 },
    stageInnerAnimate: { opacity: 1, scale: 1, y: 0 },
    stageInnerExit: reduced ? {} : { opacity: 0, scale: 0.95 },
    stageInnerTransition: { duration: reduced ? 0 : 0.32 },
    ifStep02:
      step === 0
        ? [true, { edition: Edition, reduced }]
        : [
            false,
            {
              ifStep1: step === 1 ? [true, { rhythm: Rhythm, prefs }] : [false, { brand: Brand, mark: Mark }],
            },
          ],
    rowsSteps2: steps.map((i) => {
      const s = chapter[i],
        I = [ScanLine, SlidersHorizontal, UserRound][i];
      return {
        buttonDisabled: recovery || i > step || i === step,
        buttonAriaCurrent: i === step ? "step" : undefined,
        s,
        buttonOnClick: () => go(i),
        i: I,
        whenIStep: i < step && { check: Check },
      };
    }),
  });
}
