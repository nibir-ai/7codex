import { renderScreen } from "./screenHost";
import { useState, type FormEvent } from "react";
import { Check, Eye, EyeOff, KeyRound, LoaderCircle, Mail } from "lucide-react";
import { cloud, googleLogin, authReturn } from "./supabase";
import { signIn, signUp, type Session } from "./storage";
import { message } from "./types";

export type AccountMode = "signup" | "login" | "device" | "device-signup" | "reset" | "recovery";
function Google() {
  return renderScreen("auth_google", {});
}
export function AuthForm({
  mode,
  setMode,
  deviceDone,
  recovered,
}: {
  mode: AccountMode;
  setMode: (m: AccountMode) => void;
  deviceDone: (s: Session) => Promise<void>;
  recovered: () => void;
}) {
  const [name, N] = useState(""),
    [email, E] = useState(""),
    [pass, P] = useState(""),
    [visible, V] = useState(false),
    [error, err] = useState(""),
    [busy, B] = useState(false),
    [sent, S] = useState(false);
  const device = mode === "device" || mode === "device-signup",
    creating = mode === "signup" || mode === "device-signup",
    reset = mode === "reset",
    recovery = mode === "recovery";
  const sw = (m: AccountMode) => {
    err("");
    S(false);
    P("");
    setMode(m);
  };
  async function act(f: () => Promise<void>) {
    if (busy) return;
    B(true);
    err("");
    try {
      await f();
    } catch (e) {
      err(message(e));
    } finally {
      B(false);
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    await act(async () => {
      const address = email.trim();
      if (device) {
        await deviceDone(creating ? await signUp(name, address, pass) : await signIn(address, pass));
        return;
      }
      if (reset) {
        const r = await cloud.auth.resetPasswordForEmail(address, { redirectTo: authReturn(true) });
        if (r.error) throw r.error;
        S(true);
        return;
      }
      if (recovery) {
        const r = await cloud.auth.updateUser({ password: pass });
        if (r.error) throw r.error;
        recovered();
        return;
      }
      if (creating) {
        const r = await cloud.auth.signUp({
          email: address,
          password: pass,
          options: { emailRedirectTo: authReturn() },
        });
        if (r.error) throw r.error;
        if (!r.data.session) S(true);
      } else {
        const r = await cloud.auth.signInWithPassword({ email: address, password: pass });
        if (r.error) throw r.error;
      }
    });
  }
  if (sent)
    return renderScreen("auth_email_sent", {
      mail: Mail,
      pText: reset ? "password reset" : "confirmation",
      email,
      secondaryFullOnClick: () => sw("login"),
    });
  return renderScreen("auth_fields", {
    h1Text: recovery
      ? "Set a new password."
      : reset
        ? "Reset your password."
        : device
          ? creating
            ? "Create a device library."
            : "Unlock your library."
          : creating
            ? "Create your account."
            : "Welcome back.",
    introCopyText: device
      ? "This private library is stored on this device."
      : reset
        ? "We’ll send a secure link to your account email."
        : recovery
          ? "Choose a password for your 7codex account."
          : creating
            ? "Keep your books and notes in sync across devices."
            : "Log in to open your bookshelf.",
    whenDeviceResetRecovery: !device &&
      !reset &&
      !recovery && { busy, googleFullOnClick: () => act(googleLogin), google: Google },
    submit,
    whenCreatingDevice: creating &&
      device && {
        name,
        inputOnChange: ((e) => N(e.target.value)) satisfies NonNullable<
          React.ComponentProps<"input">["onChange"]
        >,
      },
    whenRecovery: !recovery && {
      email,
      inputOnChange: ((e) => E(e.target.value)) satisfies NonNullable<
        React.ComponentProps<"input">["onChange"]
      >,
    },
    whenReset: !reset && {
      inputType: visible ? "text" : "password",
      inputAutoComplete: creating || recovery ? "new-password" : "current-password",
      inputMinLength: creating || recovery ? 8 : 1,
      pass,
      inputOnChange: ((e) => P(e.target.value)) satisfies NonNullable<
        React.ComponentProps<"input">["onChange"]
      >,
      inputPlaceholder: creating || recovery ? "At least 8 characters" : "Enter your password",
      buttonAriaLabel: visible ? "Hide password" : "Show password",
      buttonOnClick: () => V(!visible),
      ifVisible: visible ? [true, { eyeOff: EyeOff }] : [false, { eye: Eye }],
    },
    whenModeLogin: mode === "login" && { textButtonForgotOnClick: () => sw("reset") },
    whenError: error && { error },
    busy,
    ifBusy: busy ? [true, { loaderCircle: LoaderCircle }] : [false, {}],
    primaryFullText: recovery
      ? "Save new password"
      : reset
        ? "Send reset link"
        : creating
          ? device
            ? "Create device library"
            : "Create account"
          : device
            ? "Unlock library"
            : "Log in",
    whenBusyRecovery: !busy && recovery && { check: Check },
    whenRecovery2: recovery && { busy, recovered },
    whenRecovery3: !recovery && {
      ifReset: reset
        ? [true, { buttonOnClick: () => sw("login") }]
        : [
            false,
            {
              ifDevice: device
                ? [
                    true,
                    {
                      buttonOnClick: () => sw(creating ? "device" : "device-signup"),
                      buttonText: creating
                        ? "Unlock an existing device library"
                        : "Create a device-only library",
                      buttonOnClick2: () => sw("login"),
                    },
                  ]
                : [
                    false,
                    {
                      buttonOnClick: () => sw(creating ? "login" : "signup"),
                      buttonText: creating ? "Have an account? Log in" : "New reader? Create an account",
                      mutedLinkOnClick: () => sw("device"),
                      keyRound: KeyRound,
                    },
                  ],
            },
          ],
    },
  });
}
