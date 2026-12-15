/* The windows talk to the app through window.coach (set by the preload script).
   In a plain browser (for developing the screens) a simulated bridge is used instead. Created by Vznum. */
import { MockEngine } from "./mock";
import { DEFAULT_SETTINGS, type AppSettings, type CoachBridge, type CoachState, type Command, type DrawSettings, type Frame } from "./types";

type Cb<T> = (v: T) => void;
const hub = <T,>() => { const set = new Set<Cb<T>>(); return { on: (cb: Cb<T>) => { set.add(cb); return () => { set.delete(cb); }; }, emit: (v: T) => set.forEach((cb) => cb(v)) }; };

function browserBridge(): CoachBridge {
  const state = hub<CoachState>(), frame = hub<Frame>(), drawing = hub<boolean>(), tool = hub<DrawSettings>(), action = hub<"undo" | "clear">(), settings = hub<AppSettings>();
  const big = hub<boolean>();
  const engine = new MockEngine((s) => state.emit(s), (f) => frame.emit(f));
  engine.start();
  let current: AppSettings = { ...DEFAULT_SETTINGS };
  // the two pages (control and overlay) share the drawing messages through a channel
  const ch = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("speclab-coach") : null;
  ch?.addEventListener("message", (e) => {
    const m = e.data as { k: string; v: unknown };
    if (m.k === "drawing") drawing.emit(m.v as boolean);
    if (m.k === "tool") tool.emit(m.v as DrawSettings);
    if (m.k === "action") action.emit(m.v as "undo" | "clear");
    if (m.k === "settings") { current = m.v as AppSettings; settings.emit(current); }
  });
  const send = (k: string, v: unknown) => ch?.postMessage({ k, v });
  return {
    onState: state.on, onFrame: frame.on,
    command: (c: Command) => engine.command(c),
    setDrawing: (on) => { drawing.emit(on); send("drawing", on); }, onDrawing: drawing.on,
    setTool: (d) => { tool.emit(d); send("tool", d); }, onTool: tool.on,
    onDrawAction: action.on, drawAction: (a) => { action.emit(a); send("action", a); },
    getSettings: async () => current,
    setSettings: (s) => { current = { ...current, ...s }; settings.emit(current); send("settings", current); }, onSettings: settings.on,
    displays: async () => [{ index: 0, label: "Screen 1 (simulated)" }],
    ui: { big: (on) => big.emit(on), onBig: big.on, extra: () => {}, resizeStart: () => {}, resizeMove: () => {}, resizeEnd: () => {}, dragStart: () => {}, dragMove: () => {}, showLauncher: () => {}, onHudRect: () => () => {}, overlayIgnore: () => {}, openSite: () => { window.open("https://speclabsetups.com", "_blank"); }, minimize: () => {}, hideLauncher: () => {}, toggleHud: () => {}, quit: () => {}, version: "dev" },
  };
}

export const coach: CoachBridge = window.coach ?? browserBridge();
