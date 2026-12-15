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
};
contextBridge.exposeInMainWorld("coach", bridge);
