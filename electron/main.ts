/* SpecLab Coach: the app's main process. Created by Vznum.
   Two windows: a control window for the coach, and a transparent overlay on top of iRacing for drawing. */
import { app, BrowserWindow, globalShortcut, ipcMain, screen } from "electron";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Engine } from "./iracing";
import { DEFAULT_SETTINGS, type AppSettings, type Command, type DrawSettings } from "../src/shared/types";

const RENDERER = join(__dirname, "../../dist-renderer");
const DEV = process.env.VITE_DEV_URL;
let control: BrowserWindow | null = null;
let overlay: BrowserWindow | null = null;
let engine: Engine | null = null;
let drawing = false;
let settings: AppSettings = { ...DEFAULT_SETTINGS };
const settingsFile = () => join(app.getPath("userData"), "settings.json");

function loadSettings() {
  try { if (existsSync(settingsFile())) settings = { ...DEFAULT_SETTINGS, ...JSON.parse(readFileSync(settingsFile(), "utf8")) }; } catch { /* use the defaults */ }
}
function saveSettings() { try { writeFileSync(settingsFile(), JSON.stringify(settings)); } catch { /* not important */ } }

const page = (win: BrowserWindow, name: "index" | "overlay") => (DEV ? win.loadURL(`${DEV}/${name}.html`) : win.loadFile(join(RENDERER, `${name}.html`)));
const both = (channel: string, value: unknown) => { for (const w of [control, overlay]) if (w && !w.isDestroyed()) w.webContents.send(channel, value); };

function createControl() {
  control = new BrowserWindow({
    width: 1180, height: 800, minWidth: 900, minHeight: 640, backgroundColor: "#0B0E14", title: "SpecLab Coach", autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false },
  });
  void page(control, "index");
  control.on("closed", () => { control = null; app.quit(); });
}

function overlayBounds() {
  const all = screen.getAllDisplays();
  return (all[settings.display] ?? screen.getPrimaryDisplay()).bounds;
}

function createOverlay() {
  overlay = new BrowserWindow({
    ...overlayBounds(), transparent: true, frame: false, resizable: false, movable: false, skipTaskbar: true, hasShadow: false,
    alwaysOnTop: true, focusable: false, show: false, backgroundColor: "#00000000",
    webPreferences: { preload: join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false },
  });
  overlay.setAlwaysOnTop(true, "screen-saver");
  overlay.setIgnoreMouseEvents(true, { forward: true });   // clicks go to iRacing until drawing is on
  void page(overlay, "overlay");
  overlay.once("ready-to-show", () => overlay?.showInactive());
  overlay.on("closed", () => { overlay = null; });
}

function setDrawing(on: boolean) {
  drawing = on;
  if (overlay && !overlay.isDestroyed()) {
    overlay.setIgnoreMouseEvents(!on, { forward: true });
    overlay.setFocusable(on);
    if (on) overlay.focus();
  }
  both("drawing", on);
}

function registerShortcuts() {
  const key = (accel: string, fn: () => void) => { try { globalShortcut.register(accel, fn); } catch { /* the key may be taken by another app */ } };
  const cmd = (c: Command) => () => engine?.command(c);
  key("CommandOrControl+Shift+D", () => setDrawing(!drawing));
  key("CommandOrControl+Shift+Z", () => both("draw-action", "undo"));
  key("CommandOrControl+Shift+C", () => both("draw-action", "clear"));
  key("CommandOrControl+Shift+Space", cmd({ type: "toggle" }));
  key("CommandOrControl+Shift+Left", cmd({ type: "jump", to: "prevFrame" }));
  key("CommandOrControl+Shift+Right", cmd({ type: "jump", to: "nextFrame" }));
  key("CommandOrControl+Shift+Up", cmd({ type: "speed", speed: 2 }));
  key("CommandOrControl+Shift+Down", cmd({ type: "speed", speed: 2, slow: true }));
}

app.whenReady().then(async () => {
  loadSettings();
  engine = new Engine((s) => both("state", s), (f) => both("frame", f));
  createControl();
  createOverlay();
  registerShortcuts();
  await engine.start();

  ipcMain.on("command", (_e, c: Command) => engine?.command(c));
  ipcMain.on("drawing", (_e, on: boolean) => setDrawing(on));
  ipcMain.on("tool", (_e, d: DrawSettings) => both("tool", d));
  ipcMain.on("draw-action", (_e, a: "undo" | "clear") => both("draw-action", a));
  ipcMain.handle("settings:get", () => settings);
  ipcMain.on("settings:set", (_e, s: Partial<AppSettings>) => {
    const moved = s.display !== undefined && s.display !== settings.display;
    settings = { ...settings, ...s }; saveSettings(); both("settings", settings);
    if (moved && overlay && !overlay.isDestroyed()) overlay.setBounds(overlayBounds());
  });
  ipcMain.handle("displays", () => screen.getAllDisplays().map((d, i) => ({ index: i, label: `Screen ${i + 1} (${d.bounds.width}x${d.bounds.height})${d.id === screen.getPrimaryDisplay().id ? " - main" : ""}` })));
});

app.on("will-quit", () => { globalShortcut.unregisterAll(); engine?.stop(); });
app.on("window-all-closed", () => app.quit());
