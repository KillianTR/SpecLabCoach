/* SpecLab Coach: the app's main process. Created by Vznum.
   Three windows: the HUD (the small coach window that stays over iRacing), a launcher with the settings,
   and a transparent layer over the whole screen for drawing. */
import { app, BrowserWindow, dialog, globalShortcut, ipcMain, Menu, screen, shell } from "electron";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { autoUpdater } from "electron-updater";
import { Engine } from "./iracing";
import { DEFAULT_SETTINGS, type AppSettings, type Command, type DrawSettings } from "../src/shared/types";

const RENDERER = join(__dirname, "../../dist-renderer");
const ICON = app.isPackaged ? join(process.resourcesPath, "icon.png") : join(__dirname, "../../build/icon.png");
const DEV = process.env.VITE_DEV_URL;

/* Updates: the installed app looks for a newer version on start and every 4 hours, downloads it in the background and
   asks to restart. If the person says later, it installs when they close the app. */
function updates() {
  if (!app.isPackaged) return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on("update-downloaded", (info) => {
    const win = launcher && !launcher.isDestroyed() ? launcher : undefined;
    const opts = { type: "info" as const, buttons: ["Restart now", "Later"], defaultId: 0, cancelId: 1, title: "SpecLab Coach", message: "SpecLab Coach " + info.version + " is ready.", detail: "Restart to finish the update. If you choose Later, it installs when you close the app." };
    (win ? dialog.showMessageBox(win, opts) : dialog.showMessageBox(opts)).then((r) => { if (r.response === 0) { quitting = true; autoUpdater.quitAndInstall(true, true); } });
  });
  autoUpdater.on("error", (e) => console.log("update", e && e.message));
  const check = () => { autoUpdater.checkForUpdates().catch((e) => console.log("update", e && e.message)); };
  check();
  setInterval(check, 4 * 60 * 60 * 1000);
}

const BIG = { w: 1040, h: 600 }, MIN = { w: 560, h: 300 }, MAX = { w: 1700, h: 950 };

let hud: BrowserWindow | null = null;
let launcher: BrowserWindow | null = null;
let overlay: BrowserWindow | null = null;
let engine: Engine | null = null;
let drawing = false, big = false, quitting = false;
let base = { w: 660, h: 330 }, saved = { w: 660, h: 330 }, extra = 0, resizeFrom = { w: 0, h: 0 };
let settings: AppSettings = { ...DEFAULT_SETTINGS };
let dragFrom = { x: 0, y: 0 };
const settingsFile = () => join(app.getPath("userData"), "settings.json");

function loadSettings() {
  try { if (existsSync(settingsFile())) settings = { ...DEFAULT_SETTINGS, ...JSON.parse(readFileSync(settingsFile(), "utf8")) }; } catch { /* use the defaults */ }
}
function saveSettings() { try { writeFileSync(settingsFile(), JSON.stringify(settings)); } catch { /* not important */ } }

type Page = "index" | "hud" | "overlay";
const page = (win: BrowserWindow, name: Page) => (DEV ? win.loadURL(`${DEV}/${name}.html`) : win.loadFile(join(RENDERER, `${name}.html`)));
const wins = () => [hud, launcher, overlay].filter((w): w is BrowserWindow => !!w && !w.isDestroyed());
const all = (channel: string, ...args: unknown[]) => { for (const w of wins()) w.webContents.send(channel, ...args); };
const web = { preload: join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false };

function createHud() {
  base = { w: settings.hudW, h: settings.hudH }; saved = { ...base };
  const area = screen.getPrimaryDisplay().workArea;
  const x = settings.hudX >= 0 ? settings.hudX : area.x + 40, y = settings.hudY >= 0 ? settings.hudY : area.y + 40;
  hud = new BrowserWindow({
    x, y, width: base.w, height: base.h + extra, useContentSize: true, frame: false, transparent: true, backgroundColor: "#00000000", hasShadow: false,
    resizable: false, minimizable: false, maximizable: false, fullscreenable: false, alwaysOnTop: true, title: "SpecLab Coach", icon: ICON, show: false,
    webPreferences: web,
  });
  hud.setAlwaysOnTop(true, "screen-saver", 2);   // above the drawing layer
  void page(hud, "hud");
  hud.once("ready-to-show", () => hud?.show());
  // right click anywhere on the window: the options live here, not in a title bar
  hud.webContents.on("context-menu", () => hudMenu().popup({ window: hud! }));
  hud.on("moved", () => { if (!hud) return; const [px, py] = hud.getPosition(); settings = { ...settings, hudX: px, hudY: py }; saveSettings(); });
  hud.on("move", sendHudRect); hud.on("resize", sendHudRect); hud.on("show", sendHudRect); hud.on("hide", sendHudRect);
  hud.on("closed", () => { hud = null; });
}

// Where the coach window is, as the drawing layer sees it: over it the mouse goes to the coach window, not to the drawing
function sendHudRect() {
  if (!overlay || overlay.isDestroyed()) return;
  if (!hud || hud.isDestroyed() || !hud.isVisible()) return overlay.webContents.send("hud-rect", null);
  const h = hud.getBounds(), o = overlay.getBounds();
  overlay.webContents.send("hud-rect", { x: h.x - o.x, y: h.y - o.y, w: h.width, h: h.height });
}

const applySize = () => { if (hud && !hud.isDestroyed()) hud.setContentSize(Math.round(base.w), Math.round(base.h + extra)); };

function setBig(on: boolean) {
  if (on === big) return;
  big = on;
  if (on) { saved = { ...base }; base = { ...BIG }; } else base = { ...saved };
  applySize();
  all("ui:big", on);
}

function hudMenu() {
  return Menu.buildFromTemplate([
    { label: big ? "Normal size" : "Maximize graph", click: () => setBig(!big) },
    { label: "Settings and shortcuts…", click: showLauncher },
    { type: "separator" },
    { label: drawing ? "Stop drawing (Ctrl+Shift+D)" : "Start drawing (Ctrl+Shift+D)", click: () => setDrawing(!drawing) },
    { type: "separator" },
    { label: hud?.isVisible() ? "Hide the window" : "Show the window", click: toggleHud },
    { label: "Quit SpecLab Coach", click: quit },
  ]);
}

function showLauncher() {
  if (launcher && !launcher.isDestroyed()) { launcher.show(); launcher.focus(); return; }
  launcher = new BrowserWindow({
    width: 560, height: 760, frame: false, resizable: false, maximizable: false, fullscreenable: false, backgroundColor: "#0B0E14", title: "SpecLab Coach", icon: ICON,
    webPreferences: web,
  });
  launcher.setMenu(null);
  void page(launcher, "index");
  // closing the launcher only hides it; the coach window keeps running
  launcher.on("close", (e) => { if (!quitting) { e.preventDefault(); launcher?.hide(); } });
  launcher.on("closed", () => { launcher = null; });
}

function toggleHud() {
  if (!hud || hud.isDestroyed()) return createHud();
  if (hud.isVisible()) hud.hide(); else hud.show();
}
function quit() { quitting = true; app.quit(); }

const overlayBounds = () => (screen.getAllDisplays()[settings.display] ?? screen.getPrimaryDisplay()).bounds;

function createOverlay() {
  overlay = new BrowserWindow({
    ...overlayBounds(), transparent: true, frame: false, resizable: false, movable: false, skipTaskbar: true, hasShadow: false,
    alwaysOnTop: true, focusable: false, show: false, backgroundColor: "#00000000", webPreferences: web,
  });
  overlay.setAlwaysOnTop(true, "screen-saver", 1);
  overlay.setIgnoreMouseEvents(true);   // clicks go to iRacing until drawing is on
  void page(overlay, "overlay");
  overlay.once("ready-to-show", () => overlay?.showInactive());
  overlay.on("closed", () => { overlay = null; });
}

function setDrawing(on: boolean) {
  drawing = on;
  if (overlay && !overlay.isDestroyed()) {
    overlay.setIgnoreMouseEvents(!on);
    overlay.setFocusable(on);
    if (on) { overlay.focus(); sendHudRect(); hud?.moveTop(); }   // the coach window stays above the drawing
  }
  all("drawing", on);
}

function registerShortcuts() {
  const key = (accel: string, fn: () => void) => { try { globalShortcut.register(accel, fn); } catch { /* the key may be taken by another app */ } };
  const cmd = (c: Command) => () => engine?.command(c);
  key("CommandOrControl+Shift+D", () => setDrawing(!drawing));
  key("CommandOrControl+Shift+Z", () => all("draw-action", "undo"));
  key("CommandOrControl+Shift+C", () => all("draw-action", "clear"));
  key("CommandOrControl+Shift+Space", cmd({ type: "toggle" }));
  key("CommandOrControl+Shift+Left", cmd({ type: "jump", to: "prevFrame" }));
  key("CommandOrControl+Shift+Right", cmd({ type: "jump", to: "nextFrame" }));
  key("CommandOrControl+Shift+Up", cmd({ type: "speed", speed: 2 }));
  key("CommandOrControl+Shift+Down", cmd({ type: "speed", speed: 2, slow: true }));
}

function registerIpc() {
  ipcMain.on("command", (_e, c: Command) => engine?.command(c));
  ipcMain.on("drawing", (_e, on: boolean) => setDrawing(on));
  ipcMain.on("tool", (_e, d: DrawSettings) => all("tool", d));
  ipcMain.on("draw-action", (_e, a: "undo" | "clear") => all("draw-action", a));
  ipcMain.handle("settings:get", () => settings);
  ipcMain.on("settings:set", (_e, s: Partial<AppSettings>) => {
    const moved = s.display !== undefined && s.display !== settings.display;
    settings = { ...settings, ...s }; saveSettings(); all("settings", settings);
    if (moved && overlay && !overlay.isDestroyed()) overlay.setBounds(overlayBounds());
  });
  ipcMain.handle("displays", () => screen.getAllDisplays().map((d, i) => ({ index: i, label: `Screen ${i + 1} (${d.bounds.width}x${d.bounds.height})${d.id === screen.getPrimaryDisplay().id ? " - main" : ""}` })));
  ipcMain.on("ui:big", (_e, on: boolean) => setBig(on));
  // the drawing tools add height; the corner handle changes the size (the graph follows the window)
  ipcMain.on("overlay:ignore", (_e, ignore: boolean) => { if (overlay && !overlay.isDestroyed() && drawing) overlay.setIgnoreMouseEvents(ignore, { forward: true }); });
  ipcMain.on("ui:extra", (_e, h: number) => { extra = Math.max(0, Math.min(200, Number(h) || 0)); applySize(); });
  ipcMain.on("ui:resize-start", () => { resizeFrom = { ...base }; });
  ipcMain.on("ui:resize-move", (_e, dx: number, dy: number) => {
    base = { w: Math.max(MIN.w, Math.min(MAX.w, resizeFrom.w + dx)), h: Math.max(MIN.h, Math.min(MAX.h, resizeFrom.h + dy)) };
    applySize();
  });
  ipcMain.on("ui:resize-end", () => { if (!big) { saved = { ...base }; settings = { ...settings, hudW: Math.round(base.w), hudH: Math.round(base.h) }; saveSettings(); } });
  ipcMain.on("ui:drag-start", () => { if (hud) { const [x, y] = hud.getPosition(); dragFrom = { x, y }; } });
  ipcMain.on("ui:drag-move", (_e, dx: number, dy: number) => { hud?.setPosition(Math.round(dragFrom.x + dx), Math.round(dragFrom.y + dy)); });
  ipcMain.on("ui:launcher", showLauncher);
  ipcMain.on("ui:open-site", () => { void shell.openExternal("https://speclabsetups.com"); });
  ipcMain.on("ui:minimize", () => launcher?.minimize());
  ipcMain.on("ui:hide-launcher", () => launcher?.hide());
  ipcMain.on("ui:toggle-hud", toggleHud);
  ipcMain.on("ui:quit", quit);
  ipcMain.on("ui:version", (e) => { e.returnValue = app.getVersion(); });
}

// The options of the taskbar icon (right click on it)
function taskbarMenu() {
  const run = (flag: string) => (app.isPackaged ? flag : `"${app.getAppPath()}" ${flag}`);
  app.setUserTasks([
    { program: process.execPath, arguments: run("--settings"), iconPath: process.execPath, iconIndex: 0, title: "Settings and shortcuts", description: "Open the settings" },
    { program: process.execPath, arguments: run("--maximize"), iconPath: process.execPath, iconIndex: 0, title: "Maximize / normal graph", description: "Switch the size of the coach window" },
    { program: process.execPath, arguments: run("--toggle"), iconPath: process.execPath, iconIndex: 0, title: "Hide / show the window", description: "Hide or show the coach window" },
    { program: process.execPath, arguments: run("--exit"), iconPath: process.execPath, iconIndex: 0, title: "Quit", description: "Close SpecLab Coach" },
  ]);
}
function handleArgs(argv: string[]) {
  if (argv.includes("--settings")) showLauncher();
  if (argv.includes("--maximize")) setBig(!big);
  if (argv.includes("--toggle")) toggleHud();
  if (argv.includes("--exit")) quit();
  // opened again from the taskbar or the shortcut with no option: bring everything back
  if (!argv.some((a) => ["--settings", "--maximize", "--toggle", "--exit"].includes(a))) {
    if (!hud || hud.isDestroyed()) createHud(); else if (!hud.isVisible()) hud.show();
    showLauncher();
  }
}

// a startup error is shown instead of the program closing without a word
process.on("uncaughtException", (e) => { try { dialog.showErrorBox("SpecLab Coach", String(e && (e as Error).stack || e)); } catch { /* nothing else to do */ } });

if (!app.requestSingleInstanceLock()) { app.quit(); } else {
  app.on("second-instance", (_e, argv) => handleArgs(argv));
  app.setAppUserModelId("com.speclab.coach");

  app.whenReady().then(async () => {
    loadSettings();
    engine = new Engine((s) => all("state", s), (f) => all("frame", f));
    registerIpc();
    createHud();
    createOverlay();
    showLauncher();
    registerShortcuts();
    taskbarMenu();
    updates();
    await engine.start();

  });

  app.on("before-quit", () => { quitting = true; });
  app.on("will-quit", () => { globalShortcut.unregisterAll(); engine?.stop(); });
  app.on("window-all-closed", () => app.quit());
}
