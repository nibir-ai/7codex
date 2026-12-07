import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { Capacitor } from "@capacitor/core";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./theme.css";
import "./surfaces.css";
import "./shelf.css";
import "./guide.css";
import { App } from "./App";
import { loadCore } from "./core";
import { loadScreens } from "./screenHost";

const mount = document.getElementById("root")!;
Promise.all([loadCore(), loadScreens()])
  .then(() => {
    createRoot(mount).render(createElement(App));
  })
  .catch(() => {
    const panel = document.createElement("main");
    panel.className = "boot-error";
    const title = document.createElement("h1");
    title.textContent = "Reading engine unavailable";
    const retry = document.createElement("button");
    retry.className = "primary";
    retry.textContent = "Reload";
    retry.onclick = () => location.reload();
    panel.append(title, retry);
    mount.replaceChildren(panel);
  });
if (import.meta.env.PROD && !Capacitor.isNativePlatform() && "serviceWorker" in navigator) {
  void navigator.serviceWorker.register("/sw.js").catch(() => {});
}
