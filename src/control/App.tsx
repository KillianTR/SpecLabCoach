import { useEffect, useRef, useState } from "react";
import { coach } from "../shared/bridge";
import type { Command, Frame, Tool } from "../shared/types";
import markUrl from "../assets/mark.png";
import { Graph } from "./Graph";
import { useCoachState, useDrawing, useFrames, useSettings } from "./hooks";

const COLORS = ["#FACC15", "#FFFFFF", "#06B6D4", "#2563EB", "#FF4D5E", "#2EF2A0"];
const TOOLS: [Tool, string][] = [["pen", "Pen"], ["line", "Line"], ["arrow", "Arrow"], ["circle", "Circle"], ["rect", "Box"]];
const SPEEDS: [string, number, boolean][] = [["1/8", 8, true], ["1/4", 4, true], ["1/2", 2, true], ["1x", 1, false], ["2x", 2, false], ["4x", 4, false], ["8x", 8, false], ["16x", 16, false]];

const clock = (frame: number) => { const s = Math.max(0, frame) / 60; return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}.${String(Math.floor((s % 1) * 10))}`; };

export function App() {
  const state = useCoachState();
  const [settings, setSettings] = useSettings();
  const { frames, last } = useFrames(settings.windowSeconds);
  const [big, setBig] = useState(false);
  const [drawing, tool, setTool] = useDrawing();
  const [screens, setScreens] = useState<{ index: number; label: string }[]>([]);
  const [live, setLive] = useState<Frame | null>(null);
  const send = (c: Command) => coach.command(c);

  useEffect(() => { void coach.displays().then(setScreens); }, []);
  // the numbers under the graph update ten times a second
  useEffect(() => { const id = setInterval(() => setLive(last.current), 100); return () => clearInterval(id); }, [last]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === "SELECT") return;
      if (e.code === "Space") { e.preventDefault(); send({ type: "toggle" }); }
      if (e.code === "ArrowLeft") send({ type: "jump", to: "prevFrame" });
      if (e.code === "ArrowRight") send({ type: "jump", to: "nextFrame" });
      if (e.code === "Escape") setBig(false);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  if (!state) return <div className="app"><div className="top"><b>Loading…</b></div></div>;
  const status = state.connected ? { cls: "on", text: "iRacing connected" } : state.simulated ? { cls: "sim", text: "Simulated data (iRacing not running)" } : { cls: "", text: "Waiting for iRacing" };
  const speedText = state.speed === 0 ? "Paused" : (state.speed < 0 ? "◀ " : "▶ ") + (state.slowMotion ? `1/${Math.abs(state.speed)}x` : `${Math.abs(state.speed)}x`);
  const kmh = settings.units === "kmh";
  const speed = live ? (kmh ? live.speed * 3.6 : live.speed * 2.23694) : 0;
  const gear = live ? (live.gear < 0 ? "R" : live.gear === 0 ? "N" : String(live.gear)) : "-";
  const following = state.drivers.find((d) => d.carIdx === state.camCarIdx);

  const graph = (
    <div className={big ? "big" : "graph"}>
      {big && <div className="row"><h2 style={{ fontSize: 18 }}>Inputs</h2><span className="hint">Esc to close</span><button className="btn" style={{ marginLeft: "auto" }} onClick={() => setBig(false)}>Close</button></div>}
      <div className="graph"><Graph frames={frames} seconds={settings.windowSeconds} /></div>
      <div className="readouts">
        <div><small>Throttle</small><b style={{ color: "var(--green)" }}>{live?.pedals ? Math.round(live.throttle * 100) : "-"}%</b></div>
        <div><small>Brake</small><b style={{ color: "var(--red)" }}>{live?.pedals ? Math.round(live.brake * 100) : "-"}%</b></div>
        <div><small>Speed</small><b>{Math.round(speed)} <span className="hint">{kmh ? "km/h" : "mph"}</span></b></div>
        <div><small>Gear</small><b>{gear}</b></div>
      </div>
    </div>
  );
  if (big) return graph;

  return (
    <div className="app">
      <header className="top">
        <div className="brand"><img src={markUrl} alt="" /><div><b>SPEC LAB</b><i>COACH</i></div></div>
        <span className={"status " + status.cls}>{status.text}</span>
      </header>
      <div className="grid">
        <div className="col">
          <section className="panel">
            <h2>Telemetry <button className="btn sm" onClick={() => setBig(true)}>⤢ Maximize</button></h2>
            {graph}
          </section>
          <section className="panel">
            <h2>Replay <span className="time">{state.isReplay ? "" : "live session · "}{speedText} · {clock(state.frame)} / {clock(state.frameEnd)}</span></h2>
            <div className="row">
              <button className="btn" title="Start" onClick={() => send({ type: "jump", to: "start" })}>⏮</button>
              <button className="btn" title="Previous lap" onClick={() => send({ type: "jump", to: "prevLap" })}>⏪ Lap</button>
              <button className="btn" title="Previous frame (←)" onClick={() => send({ type: "jump", to: "prevFrame" })}>◂</button>
              <button className="btn primary" style={{ minWidth: 84 }} title="Play / pause (Space)" onClick={() => send({ type: "toggle" })}>{state.speed === 0 ? "▶ Play" : "❚❚ Pause"}</button>
              <button className="btn" title="Next frame (→)" onClick={() => send({ type: "jump", to: "nextFrame" })}>▸</button>
              <button className="btn" title="Next lap" onClick={() => send({ type: "jump", to: "nextLap" })}>Lap ⏩</button>
              <button className="btn" title="End" onClick={() => send({ type: "jump", to: "end" })}>⏭</button>
              <button className="btn" title="Previous incident" onClick={() => send({ type: "jump", to: "prevIncident" })}>◂ Incident</button>
              <button className="btn" title="Next incident" onClick={() => send({ type: "jump", to: "nextIncident" })}>Incident ▸</button>
            </div>
            <div className="row" style={{ marginTop: 10 }}>
              <span className="hint">Speed</span>
              <button className="btn sm" onClick={() => send({ type: "speed", speed: -1 })}>◀ Rewind</button>
              <button className="btn sm" onClick={() => send({ type: "speed", speed: -4 })}>◀◀ Fast rewind</button>
              {SPEEDS.map(([name, v, slow]) => <button key={name} className={"btn sm" + (state.speed === v && state.slowMotion === slow ? " on" : "")} onClick={() => send({ type: "speed", speed: v, slow })}>{name}</button>)}
            </div>
            <input className="seek" type="range" min={0} max={Math.max(1, state.frameEnd)} value={state.frame} onChange={(e) => send({ type: "seek", frame: Number(e.target.value) })} />
          </section>
        </div>
        <div className="col">
          <section className="panel">
            <h2>Camera</h2>
            <div className="row" style={{ display: "grid", gap: 10 }}>
              <label className="f">Car to follow
                <select value={state.camCarIdx} onChange={(e) => send({ type: "camera", carIdx: Number(e.target.value) })}>
                  {state.drivers.map((d) => <option key={d.carIdx} value={d.carIdx}>#{d.number} {d.name}</option>)}
                </select>
              </label>
              <label className="f">View
                <select value={state.camGroup} onChange={(e) => send({ type: "camera", group: Number(e.target.value) })}>
                  {state.cameras.map((g) => <option key={g.num} value={g.num}>{g.name}</option>)}
                </select>
              </label>
              {following && <span className="hint">{following.car}</span>}
            </div>
          </section>
          <section className="panel">
            <h2>Draw on screen <button className={"btn sm" + (drawing ? " on" : "")} onClick={() => coach.setDrawing(!drawing)}>{drawing ? "Drawing ON" : "Start drawing"}</button></h2>
            <div className="row">{TOOLS.map(([t, name]) => <button key={t} className={"btn sm" + (tool.tool === t ? " on" : "")} onClick={() => setTool({ tool: t })}>{name}</button>)}</div>
            <div className="swatches" style={{ margin: "10px 0" }}>{COLORS.map((c) => <button key={c} className={"sw" + (tool.color === c ? " on" : "")} style={{ background: c }} aria-label={c} onClick={() => setTool({ color: c })} />)}</div>
            <label className="f">Thickness {tool.width}px<input type="range" min={2} max={18} value={tool.width} onChange={(e) => setTool({ width: Number(e.target.value) })} /></label>
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn sm" onClick={() => coach.drawAction("undo")}>Undo</button>
              <button className="btn sm" onClick={() => coach.drawAction("clear")}>Clear all</button>
            </div>
            <p className="hint" style={{ marginTop: 10 }}>While drawing is on, the mouse draws over the game. Turn it off to click in iRacing again.</p>
          </section>
          <section className="panel">
            <h2>Settings</h2>
            <div style={{ display: "grid", gap: 10 }}>
              <label className="f">Overlay screen
                <select value={settings.display} onChange={(e) => setSettings({ display: Number(e.target.value) })}>{screens.map((s) => <option key={s.index} value={s.index}>{s.label}</option>)}</select>
              </label>
              <label className="f">Graph length
                <select value={settings.windowSeconds} onChange={(e) => setSettings({ windowSeconds: Number(e.target.value) })}>{[6, 12, 20, 30].map((n) => <option key={n} value={n}>{n} seconds</option>)}</select>
              </label>
              <label className="f">Units
                <select value={settings.units} onChange={(e) => setSettings({ units: e.target.value as "kmh" | "mph" })}><option value="kmh">km/h</option><option value="mph">mph</option></select>
              </label>
              <label className="f">Show inputs over the game
                <select value={settings.overlayGraph ? settings.overlayGraphSize : "off"} onChange={(e) => e.target.value === "off" ? setSettings({ overlayGraph: false }) : setSettings({ overlayGraph: true, overlayGraphSize: e.target.value as "s" | "m" | "l" })}>
                  <option value="off">Off</option><option value="s">Small</option><option value="m">Medium</option><option value="l">Large (maximized)</option>
                </select>
              </label>
            </div>
          </section>
          <section className="panel">
            <h2>Shortcuts (work inside iRacing)</h2>
            <p className="keys"><b>Ctrl+Shift+D</b> drawing on / off<br /><b>Ctrl+Shift+Z</b> undo · <b>Ctrl+Shift+C</b> clear<br /><b>Ctrl+Shift+Space</b> play / pause<br /><b>Ctrl+Shift+← →</b> frame by frame<br /><b>Ctrl+Shift+↑ ↓</b> 2x / slow motion</p>
          </section>
        </div>
      </div>
    </div>
  );
}
