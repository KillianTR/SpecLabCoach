import { useEffect, useRef, useState } from "react";
import { coach } from "../shared/bridge";
import { DEFAULT_SETTINGS, type AppSettings, type CoachState, type DrawSettings, type Frame } from "../shared/types";

export function useCoachState(): CoachState | null {
  const [s, setS] = useState<CoachState | null>(null);
  useEffect(() => coach.onState(setS), []);
  return s;
}

/** The last seconds of telemetry, kept in a ring that is not part of React state (it changes 60 times a second) */
export function useFrames(seconds: number) {
  const frames = useRef<Frame[]>([]);
  const last = useRef<Frame | null>(null);
  useEffect(() => coach.onFrame((f) => {
    last.current = f;
    const list = frames.current; list.push(f);
    const cutoff = f.t - (seconds + 2) * 1000;
    while (list.length && list[0].t < cutoff) list.shift();
  }), [seconds]);
  return { frames, last };
}

export function useSettings(): [AppSettings, (s: Partial<AppSettings>) => void] {
  const [s, setS] = useState<AppSettings>(DEFAULT_SETTINGS);
  useEffect(() => { void coach.getSettings().then(setS); return coach.onSettings(setS); }, []);
  return [s, (p) => coach.setSettings(p)];
}

export function useDrawing(): [boolean, DrawSettings, (d: Partial<DrawSettings>) => void] {
  const [on, setOn] = useState(false);
  const [tool, setTool] = useState<DrawSettings>({ tool: "pen", color: "#FACC15", width: 6 });
  useEffect(() => { const a = coach.onDrawing(setOn), b = coach.onTool(setTool); return () => { a(); b(); }; }, []);
  return [on, tool, (d) => coach.setTool({ ...tool, ...d })];
}
