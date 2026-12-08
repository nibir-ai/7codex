import {createRoot} from "react-dom/client";
import {Capacitor} from "@capacitor/core";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./theme.css";
import "./surfaces.css";
import "./shelf.css";
import {App} from "./App";
import {BootLoader} from "./Boot";
import {loadCore} from "./core";
const root=createRoot(document.getElementById("root")!);
// Render immediately with the animated loader; the WASM engine loads in the
// background (scan/streak degrade gracefully until it is ready).
root.render(<BootLoader/>);
void loadCore().catch(()=>{ /* engine retries on next scan/streak call */ });
requestAnimationFrame(()=>root.render(<App/>));
if(import.meta.env.PROD&&!Capacitor.isNativePlatform()&&"serviceWorker" in navigator)void navigator.serviceWorker.register("/sw.js").catch(()=>{});
