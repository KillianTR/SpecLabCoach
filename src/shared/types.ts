/* Types shared by the main process and both windows. Created by Vznum. */

export interface Driver { carIdx: number; number: string; name: string; car: string }
export interface CameraGroup { num: number; name: string }

export interface CoachState {
  connected: boolean;       // iRacing is running and sending data
  simulated: boolean;       // the built-in simulator is running instead
  track: string;
  playerCarIdx: number;
  drivers: Driver[];
  cameras: CameraGroup[];
  isReplay: boolean;
  frame: number;            // current replay frame (60 per second at 1x)
  frameEnd: number;
  speed: number;            // 0 = paused, negative = backwards
  slowMotion: boolean;      // when true the speed is a fraction (1/speed)
  camCarIdx: number;        // the car the camera is following
  camGroup: number;
  lap: number;              // lap number of the followed car
  lastLap: number;          // seconds, 0 when there is none
  bestLap: number;
}

/** One telemetry sample (about 60 per second) */
export interface Frame {
  t: number;                // milliseconds since the app started
  throttle: number;         // 0..1
  brake: number;            // 0..1
  clutch: number;           // 0..1
  steer: number;            // -1..1 (left..right), of the steering lock
  speed: number;            // metres per second
  gear: number;             // -1 reverse, 0 neutral
  rpm: number;
  lapPct: number;           // 0..1 along the lap
  carIdx: number;           // the car these numbers belong to
  pedals: boolean;          // iRacing only gives the pedals of the player's own car
}

export type Command =
  | { type: "pause" } | { type: "play" } | { type: "toggle" }
  | { type: "speed"; speed: number; slow?: boolean }
  | { type: "seek"; frame: number }
  | { type: "jump"; to: "start" | "end" | "prevLap" | "nextLap" | "prevFrame" | "nextFrame" | "prevIncident" | "nextIncident" }
  | { type: "camera"; carIdx?: number; group?: number };

export type Tool = "pen" | "line" | "arrow" | "circle" | "rect";
export interface DrawSettings { tool: Tool; color: string; width: number }

export interface AppSettings {
  display: number;          // index of the screen the overlay covers
  windowSeconds: number;    // how many seconds of inputs the graph shows
  units: "kmh" | "mph";
  overlayGraph: boolean;    // show the inputs graph over the game
  overlayGraphSize: "s" | "m" | "l";
  graphAuto: boolean;       // the graph shows more or fewer seconds as the window grows or shrinks
  hudW: number;             // size of the coach window
  hudH: number;
  hudX: number;             // where the coach window was left (-1 = default place)
  hudY: number;
}

export const DEFAULT_SETTINGS: AppSettings = { display: 0, windowSeconds: 12, units: "kmh", overlayGraph: false, overlayGraphSize: "m", graphAuto: true, hudW: 660, hudH: 330, hudX: -1, hudY: -1 };

/** What the preload script gives the windows (window.coach) */
export interface CoachBridge {
  onState(cb: (s: CoachState) => void): () => void;
  onFrame(cb: (f: Frame) => void): () => void;
  command(c: Command): void;
  // drawing
  setDrawing(on: boolean): void;
  onDrawing(cb: (on: boolean) => void): () => void;
  setTool(d: DrawSettings): void;
  onTool(cb: (d: DrawSettings) => void): () => void;
  onDrawAction(cb: (a: "undo" | "clear") => void): () => void;
  drawAction(a: "undo" | "clear"): void;
  // settings and screens
  getSettings(): Promise<AppSettings>;
  setSettings(s: Partial<AppSettings>): void;
  onSettings(cb: (s: AppSettings) => void): () => void;
  displays(): Promise<{ index: number; label: string }[]>;
  // the coach window (HUD) and the launcher
  ui: {
    big: (on: boolean) => void;               // the big graph view
    onBig: (cb: (on: boolean) => void) => () => void;
    extra: (height: number) => void;          // extra height the window needs (the drawing tools)
    resizeStart: () => void;                  // the corner handle
    resizeMove: (dx: number, dy: number) => void;
    resizeEnd: () => void;
    dragStart: () => void;
    dragMove: (dx: number, dy: number) => void;
    showLauncher: () => void;
    onHudRect: (cb: (r: { x: number; y: number; w: number; h: number } | null) => void) => () => void;   // where the coach window is, in the drawing layer
    overlayIgnore: (ignore: boolean) => void; // the drawing layer lets the mouse through (over the coach window)
    openSite: () => void;                     // opens speclabsetups.com in the browser
    minimize: () => void;                     // launcher only
    hideLauncher: () => void;
    toggleHud: () => void;
    quit: () => void;
    version: string;
  };
}

declare global { interface Window { coach?: CoachBridge } }
