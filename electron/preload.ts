/* Exposes a small, fixed set of functions to the windows. Created by Vznum. */
import { contextBridge, ipcRenderer } from "electron";
import type { CoachBridge } from "../src/shared/types";

const listen = <T>(channel: string, cb: (v: T) => void) => {
  const handler = (_e: unknown, v: T) => cb(v);
  ipcRenderer.on(channel, handler);
  return () => { ipcRenderer.removeListener(channel, handler); };
};

const bridge: CoachBridge = {
  onState: (cb) => listen("state", cb),
  onFrame: (cb) => listen("frame", cb),
  command: (c) => ipcRenderer.send("command", c),
  setDrawing: (on) => ipcRenderer.send("drawing", on),
  onDrawing: (cb) => listen("drawing", cb),
  setTool: (d) => ipcRenderer.send("tool", d),
  onTool: (cb) => listen("tool", cb),
  onDrawAction: (cb) => listen("draw-action", cb),
  drawAction: (a) => ipcRenderer.send("draw-action", a),
  getSettings: () => ipcRenderer.invoke("settings:get"),
  setSettings: (s) => ipcRenderer.send("settings:set", s),
  onSettings: (cb) => listen("settings", cb),
  displays: () => ipcRenderer.invoke("displays"),
  ui: {
    big: (on) => ipcRenderer.send("ui:big", on),
    onBig: (cb) => listen("ui:big", cb),
    extra: (h) => ipcRenderer.send("ui:extra", h),
    resizeStart: () => ipcRenderer.send("ui:resize-start"),
    resizeMove: (dx, dy) => ipcRenderer.send("ui:resize-move", dx, dy),
    resizeEnd: () => ipcRenderer.send("ui:resize-end"),
    dragStart: () => ipcRenderer.send("ui:drag-start"),
    dragMove: (dx, dy) => ipcRenderer.send("ui:drag-move", dx, dy),
    showLauncher: () => ipcRenderer.send("ui:launcher"),
    onHudRect: (cb) => listen("hud-rect", cb),
    overlayIgnore: (ignore) => ipcRenderer.send("overlay:ignore", ignore),
    openSite: () => ipcRenderer.send("ui:open-site"),
    minimize: () => ipcRenderer.send("ui:minimize"),
    hideLauncher: () => ipcRenderer.send("ui:hide-launcher"),
    toggleHud: () => ipcRenderer.send("ui:toggle-hud"),
    quit: () => ipcRenderer.send("ui:quit"),
    version: ipcRenderer.sendSync("ui:version") as string,
  },
};
contextBridge.exposeInMainWorld("coach", bridge);
