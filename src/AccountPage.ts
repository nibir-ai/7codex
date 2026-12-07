import { renderScreen } from "./screenHost";
import { useEffect, useState } from "react";
import { version } from "../package.json";
import {
  Check,
  Cloud,
  CloudOff,
  Download,
  KeyRound,
  LockKeyhole,
  LogOut,
  Palette,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  UserRound,
} from "lucide-react";
import { cloud } from "./supabase";
import { authReturn } from "./supabase";
import {
  changeDevicePassword,
  clearCloudCache,
  forgetDeviceAccount,
  readDeviceLibrary,
  type Session,
} from "./storage";
import { resolveConflict } from "./cloudLibrary";
import { onlineAccount, type Account } from "./reader";
import { Dialog } from "./UI";
import { Swatches } from "./Identity";
import { LibraryTools } from "./LibraryTools";
import { androidReader, ReaderDevice } from "./native";
import { BookOpen, Flame } from "lucide-react";
import { mergeLibrary } from "./backup";
import { defaults, message, type Library, type Preferences } from "./types";

type Action = "name" | "password" | "delete" | "import" | "conflicts" | null;
interface Props {
  requestDelete: boolean;
  consumeDelete: () => void;
  account: Account;
  change: (l: Library) => Promise<void>;
  refresh: () => Promise<void>;
  syncing: boolean;
  syncError: string;
  logout: () => Promise<void>;
  updatedLocal: (s: Session) => void;
  tour: () => void;
  replayGuide: () => void;
  tell: (s: string) => void;
}
export function AccountPage({
  requestDelete,
  consumeDelete,
  account: a,
  change,
  refresh,
  syncing,
  syncError,
  logout,
  updatedLocal,
  tour,
  replayGuide,
  tell,
}: Props) {
  const [action, A] = useState<Action>(null),
    [value, V] = useState(""),
    [secret, P] = useState(""),
    [busy, B] = useState(false),
    [error, E] = useState("");
  useEffect(() => {
    if (requestDelete) {
      A("delete");
      consumeDelete();
    }
  }, [requestDelete, consumeDelete]);
  const [pendingGoal, setPendingGoal] = useState<number | null>(null);
  const isCloud = onlineAccount(a),
    prefs = a.library.preferences || defaults;
  function start(which: Action) {
    V(which === "name" ? a.name : "");
    P("");
    E("");
    A(which);
  }
  async function task(fn: () => Promise<void>) {
    if (busy) return;
    B(true);
    E("");
    try {
      await fn();
    } catch (e) {
      E(message(e));
    } finally {
      B(false);
    }
  }
  async function pref(p: Partial<Preferences>) {
    await task(async () => {
      await change({ ...a.library, preferences: { ...prefs, ...p } });
    });
  }
  async function submit() {
    if (action === "name") {
      const name = value.trim();
      if (!name) throw Error("Enter a reader name.");
      await change({ ...a.library, readerName: name });
      tell("Reader name updated");
    }
    if (action === "password") {
      if (isCloud) {
        const { error } = await cloud.auth.resetPasswordForEmail(a.email, { redirectTo: authReturn(true) });
        if (error) throw error;
        tell("Password reset link sent");
      } else {
        updatedLocal(await changeDevicePassword(a, secret, value));
        tell("Password updated");
      }
    }
    if (action === "import") {
      const { library: l } = await readDeviceLibrary(value, secret);
      await change(mergeLibrary(a.library, l).library);
      tell("Device library imported");
    }
    if (action === "delete") {
      if (value.trim() !== a.email) throw Error("Enter your account email to confirm.");
      if (isCloud) {
        const r = await cloud.functions.invoke("account-delete", { body: { confirm: true } });
        if (r.error) {
          const code = await r.error.context?.json?.().catch(() => null);
          throw Error(
            code?.code === "RECENT_SIGN_IN_REQUIRED"
              ? "Log out and sign in again before deleting your account."
              : "Could not delete the account. Sign in again and retry.",
          );
        }
        await clearCloudCache(a.cloudId);
      } else await forgetDeviceAccount(a, secret);
      await logout();
      return;
    }
    A(null);
  }
  const row = (Icon: typeof UserRound, title: string, detail: string, fn: () => void) =>
    renderScreen("account_page_row", { busy, fn, icon: Icon, title, detail });
  return renderScreen("account_settings", {
    avatarBigText: a.name.trim().slice(0, 1).toUpperCase(),
    aName: a.name,
    aEmail: a.email,
    secondaryOnClick: () => start("name"),
    ifIsCloud: isCloud ? [true, { cloud: Cloud }] : [false, { lockKeyhole: LockKeyhole }],
    bText: isCloud ? "Synced account" : "Device library",
    smallText: isCloud
      ? syncing
        ? "Syncing changes…"
        : a.conflicts.length
          ? "Resolve changes from another device"
          : syncError || (a.pending ? a.pending + " changes waiting to sync" : "Changes saved to Supabase")
      : "Encrypted and saved on this device",
    whenIsCloud: isCloud && {
      roundOnClick: () => void refresh(),
      refreshCw: RefreshCw,
      refreshCwClassName: syncing ? "spin" : "",
    },
    groupText:
      isCloud &&
      a.conflicts.length > 0 &&
      row(CloudOff, "Review conflicts", a.conflicts.length + " items", () => start("conflicts")),
    groupText2:
      isCloud &&
      row(Download, "Import device library", "Bring in books and notes from an earlier install", () =>
        start("import"),
      ),
    groupText3: row(RotateCcw, "Revisit setup", "Reading goal and accent", tour),
    tourRow: row(BookOpen, "Replay reader tour", "Explore your shelf, activity and notebook", replayGuide),
    whenAndroidReader: androidReader && {
      rowsDeskContinueReadingYourBookAnd: (
        [
          ["desk", "Continue reading", "Your book and bookmark", BookOpen],
          ["week", "Reading week", "Your streak and weekly goal", Flame],
        ] as const
      ).map(([kind, title, detail, Icon]) => ({
        kind,
        settingsRowOnClick: () =>
          void ReaderDevice.pinWidget({ kind })
            .then((result) => {
              if (!result.requested) tell("Open your home screen’s widget picker and choose 7codex.");
            })
            .catch(() => tell("Open your home screen’s widget picker and choose 7codex.")),
        icon: Icon,
        title,
        detail,
      })),
    },
    libraryTools: LibraryTools,
    aLibrary: a.library,
    change,
    tell,
    groupText4: row(
      KeyRound,
      isCloud ? "Reset password" : "Change password",
      isCloud ? "Send a recovery link to your email" : "Choose a new library password",
      () => start("password"),
    ),
    groupText5: row(
      LogOut,
      "Log out",
      isCloud && a.pending ? "Pending changes will sync on your next login" : "Close this reader session",
      () => void task(logout),
    ),
    groupText6: row(Trash2, "Delete account", "Permanently delete your library and profile", () =>
      start("delete"),
    ),
    palette: Palette,
    swatches: Swatches,
    prefsAccent: prefs.accent,
    swatchesChange: ((accent) => void pref({ accent })) satisfies NonNullable<
      React.ComponentProps<typeof Swatches>["change"]
    >,
    smallText2: pendingGoal ?? prefs.goal,
    smallText3: (pendingGoal ?? prefs.goal) === 1 ? "day" : "days",
    rows123456: [1, 2, 3, 4, 5, 6, 7].map((n) => ({
      n,
      busy,
      buttonAriaLabel: n + " " + (n === 1 ? "day" : "days") + " per week",
      buttonAriaPressed: n === (pendingGoal ?? prefs.goal),
      buttonOnClick: async () => {
        if (busy || n === prefs.goal) return;
        setPendingGoal(n);
        await pref({ goal: n });
        setPendingGoal(null);
      },
    })),
    rowsMotionHapticsAsConst: (["motion", "haptics"] as const).map((k) => ({
      k,
      switchRowAriaChecked: prefs[k],
      busy,
      switchRowOnClick: () => void pref({ [k]: !prefs[k] }),
      spanText: k === "motion" ? "Interface motion" : "Haptic feedback",
      iClassName: "switch-track " + (prefs[k] ? "on" : ""),
    })),
    version,
    whenErrorAction: error && !action && { error },
    whenAction: action && {
      dialog: Dialog,
      dialogClose: () => {
        if (!busy) A(null);
      },
      shieldCheck: ShieldCheck,
      dialogTitleText: {
        name: "Edit reader name",
        password: isCloud ? "Reset password" : "Change password",
        delete: "Delete your account?",
        import: "Import device library",
        conflicts: "Review conflicts",
      }[action],
      ifActionConflictsIsCloud:
        action === "conflicts" && isCloud
          ? [
              true,
              {
                rowsAConflicts: a.conflicts.map((k) => ({
                  k,
                  rowsTrueFalse: [true, false].map((local) => ({
                    secondaryKey: String(local),
                    secondaryOnClick: () =>
                      void task(async () => {
                        await resolveConflict(a.cloudId, k, local);
                        await refresh();
                        A(null);
                      }),
                    secondaryText: local ? "Keep this device" : "Use synced version",
                  })),
                })),
              },
            ]
          : [
              false,
              {
                formOnSubmit: ((e) => {
                  e.preventDefault();
                  void task(submit);
                }) satisfies NonNullable<React.ComponentProps<"form">["onSubmit"]>,
                whenActionName: action === "name" && {
                  value,
                  inputOnChange: ((e) => V(e.target.value)) satisfies NonNullable<
                    React.ComponentProps<"input">["onChange"]
                  >,
                },
                whenActionPassword: action === "password" && {
                  ifIsCloud: isCloud
                    ? [true, { aEmail: a.email }]
                    : [
                        false,
                        {
                          secret,
                          inputOnChange: ((e) => P(e.target.value)) satisfies NonNullable<
                            React.ComponentProps<"input">["onChange"]
                          >,
                          value,
                          inputOnChange2: ((e) => V(e.target.value)) satisfies NonNullable<
                            React.ComponentProps<"input">["onChange"]
                          >,
                        },
                      ],
                },
                whenActionImport: action === "import" && {
                  value,
                  inputOnChange: ((e) => V(e.target.value)) satisfies NonNullable<
                    React.ComponentProps<"input">["onChange"]
                  >,
                  secret,
                  inputOnChange2: ((e) => P(e.target.value)) satisfies NonNullable<
                    React.ComponentProps<"input">["onChange"]
                  >,
                },
                whenActionDelete: action === "delete" && {
                  aEmail: a.email,
                  value,
                  inputOnChange: ((e) => V(e.target.value)) satisfies NonNullable<
                    React.ComponentProps<"input">["onChange"]
                  >,
                  whenIsCloud: !isCloud && {
                    secret,
                    inputOnChange: ((e) => P(e.target.value)) satisfies NonNullable<
                      React.ComponentProps<"input">["onChange"]
                    >,
                  },
                },
                whenError: error && { error },
                buttonDisabled: busy || (action === "delete" && value !== a.email),
                buttonClassName: (action === "delete" ? "danger" : "primary") + " full",
                buttonText: busy
                  ? "Saving…"
                  : action === "delete"
                    ? "Delete account permanently"
                    : action === "import"
                      ? "Import library"
                      : action === "password" && isCloud
                        ? "Send reset link"
                        : "Save changes",
              },
            ],
    },
  });
}
