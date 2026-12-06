import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

export type CameraResult =
  | { action: "isbn"; isbn: string }
  | { action: "type" | "cancel" | "unavailable" | "permission" };

interface ReaderDevicePlugin {
  scan(): Promise<CameraResult>;
  tick(): Promise<void>;
  widgets(options:{snapshot: Record<string,unknown>|null}): Promise<void>;
  pinWidget(options:{kind:"desk"|"week"}): Promise<{requested:boolean}>;
  takeWidgetAction(): Promise<{action?:string;isbn?:string}>;
  addListener(event:"widgetAction",callback:()=>void):Promise<PluginListenerHandle>;
}

export const androidReader = Capacitor.getPlatform() === "android";
export const ReaderDevice = registerPlugin<ReaderDevicePlugin>("ReaderDevice");
export const BackupFiles = registerPlugin<{
  begin(): Promise<{token:string}>;
  append(options:{token:string;text:string}): Promise<void>;
  save(options:{token:string;name:string}): Promise<{saved:boolean}>;
  discard(options:{token:string}): Promise<void>;
}>("BackupFiles");
