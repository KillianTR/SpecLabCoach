/* The coach window: a small panel that sits over iRacing like one more overlay. Created by Vznum. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { coach } from "../shared/bridge";
import type { Command, Tool } from "../shared/types";
import markUrl from "../assets/mark.png";
import { Graph } from "../control/Graph";
import { useCoachState, useDrawing, useFrames, useSettings } from "../control/hooks";

const FWD = [1, 2, 4, 8, 16], BACK = [-1, -2, -4, -8], SLOW = [2, 4, 8];
const COLORS = ["#FACC15", "#FFFFFF", "#06B6D4", "#2563EB", "#FF4D5E", "#2EF2A0"];
// The only camera views the coaches use, in the order they rotate
const VIEWS = ["nose", "chase", "far chase", "cockpit"];
const TOOLS: [Tool, string][] = [["pen", "Pen"], ["line", "Line"], ["arrow", "Arrow"], ["circle", "Circle"], ["rect", "Box"]];

const lapTime = (s: number) => (s > 0 ? `${Math.floor(s / 60)}:${(s % 60).toFixed(3).padStart(6, "0")}` : "--:--.---");

/* Icons drawn here so nothing depends on fonts */
const Icon = ({ d, size = 18 }: { d: string; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={d} /></svg>;
const I = {
  play: "M8 5v14l11-7z", pause: "M6 5h4v14H6zM14 5h4v14h-4z",
  ff: "M4 6v12l8-6zM12 6v12l8-6z", rew: "M20 6v12l-8-6zM12 6v12l-8-6z",
  stepF: "M6 5v14l9-7zM17 5h2v14h-2z", stepB: "M18 5v14l-9-7zM5 5h2v14H5z",
  slow: "M12 4a8 8 0 100 16 8 8 0 000-16zm1 4v4.4l3 1.8-.8 1.3L11 13V8z",
  lapB: "M4 6h2v12H4zM8 12l6-6v12zM14 12l6-6v12z", lapF: "M18 6h2v12h-2zM16 12l-6-6v12zM10 12L4 6v12z",
  pen: "M4 17.3V20h2.7L18.8 7.9l-2.7-2.7zM20.7 5.6a1 1 0 000-1.4l-1.9-1.9a1 1 0 00-1.4 0l-1.3 1.3 3.3 3.3z",
  prev: "M15 6l-6 6 6 6z", next: "M9 6l6 6-6 6z",
};

export function Hud() {
  const state = useCoachState();
  const [settings] = useSettings();
  const { frames, last } = useFrames(settings.graphAuto ? 40 : settings.windowSeconds);
  const [drawing, tool, setTool] = useDrawing();
  const [big, setBig] = useState(false);
  const [live, setLive] = useState(last.current);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const send = (c: Command) => coach.command(c);
  const latest = useRef(state);
  latest.current = state;
  const cycling = useRef(false);

  useEffect(() => coach.ui.onBig(setBig), []);
  useEffect(() => { const id = setInterval(() => setLive(last.current), 100); return () => clearInterval(id); }, [last]);
  // the drawing tools take some height below: the window makes room for them
  useEffect(() => { coach.ui.extra(drawing ? 46 : 0); }, [drawing]);
  const sizing = useRef<{ x: number; y: number } | null>(null);
  const grabDown = (e: React.PointerEvent) => { (e.currentTarget as Element).setPointerCapture(e.pointerId); sizing.current = { x: e.screenX, y: e.screenY }; coach.ui.resizeStart(); e.stopPropagation(); };
  const grabMove = (e: React.PointerEvent) => { if (sizing.current) coach.ui.resizeMove(e.screenX - sizing.current.x, e.screenY - sizing.current.y); };
  const grabUp = () => { if (sizing.current) { sizing.current = null; coach.ui.resizeEnd(); } };

  if (!state) return <div className="hud"><div className="hud-top"><b>…</b></div></div>;
  const own = state.camCarIdx === state.playerCarIdx;
  const driver = state.drivers.find((d) => d.carIdx === state.camCarIdx);
  const camera = state.cameras.find((c) => c.num === state.camGroup);
  const kmh = settings.units === "kmh";
  const speed = live ? Math.round(live.speed * (kmh ? 3.6 : 2.23694)) : 0;
  const gear = live ? (live.gear < 0 ? "R" : live.gear === 0 ? "N" : String(live.gear)) : "-";
  const pedals = !!live?.pedals;
  const playing = state.speed !== 0;
  const speedLabel = state.speed === 0 ? "PAUSED" : (state.speed < 0 ? "-" : "") + (state.slowMotion ? `1/${Math.abs(state.speed)}x` : `${Math.abs(state.speed)}x`);

  const next = (list: number[], now: number) => list[(list.indexOf(now) + 1) % list.length] ?? list[0];
  const fastForward = () => send({ type: "speed", speed: !state.slowMotion && FWD.includes(state.speed) ? next(FWD, state.speed) : 2 });
  const rewind = () => send({ type: "speed", speed: BACK.includes(state.speed) ? next(BACK, state.speed) : -1 });
  const slowMo = () => send({ type: "speed", speed: state.slowMotion && SLOW.includes(state.speed) ? next(SLOW, state.speed) : 2, slow: true });
  const step = <T,>(list: T[], now: T, by: number) => list[(list.indexOf(now) + by + list.length) % list.length];
  // Some views are not allowed in every session: if iRacing does not take one, the next is tried
  const cycleView = async (dir: number) => {
    if (cycling.current || !views.length) return;
    cycling.current = true;
    let at = latest.current?.camGroup ?? state.camGroup;
    if (!views.includes(at)) at = dir > 0 ? views[views.length - 1] : views[0];
    for (let i = 0; i < views.length; i++) {
      at = step(views, at, dir);
      send({ type: "camera", group: at });
      await new Promise((r) => setTimeout(r, 400));
      if (latest.current?.camGroup === at) break;
    }
    cycling.current = false;
  };
  const cars = state.drivers.map((d) => d.carIdx), views = VIEWS.map((n) => state.cameras.find((c) => c.name.trim().toLowerCase() === n)?.num).filter((n): n is number => n !== undefined);

  const down = (e: React.PointerEvent) => {
    if ((e.target as Element).closest("button")) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    drag.current = { x: e.screenX, y: e.screenY }; coach.ui.dragStart();
  };
  const move = (e: React.PointerEvent) => { if (drag.current) coach.ui.dragMove(e.screenX - drag.current.x, e.screenY - drag.current.y); };
  const up = () => { drag.current = null; };

  const btn = (title: string, icon: string, onClick: () => void, on = false) => <button type="button" className={"hb" + (on ? " on" : "")} title={title} aria-label={title} onClick={onClick}><Icon d={icon} /></button>;

  return (
    <div className={"hud" + (big ? " big" : "")}>
      <div className="hud-top" onPointerDown={down} onPointerMove={move} onPointerUp={up} onDoubleClick={() => coach.ui.big(!big)}>
        <img src={markUrl} alt="" />
        <div className="lapbox"><small>LAP</small><b>{state.lap > 0 ? state.lap : "-"}</b></div>
        <div className="who"><span className={"chip" + (own ? " you" : "")}>{own ? "YOU" : driver ? "#" + driver.number : "—"}</span><b>{driver ? driver.name : "—"}</b><small>{driver?.car}</small></div>
        <div className="times"><span><small>LAST</small>{lapTime(state.lastLap)}</span><span><small>BEST</small>{lapTime(state.bestLap)}</span></div>
      </div>

      <div className="hud-main">
        <div className="pad">
          {btn("Rewind (click again for faster)", I.rew, rewind, state.speed < 0)}
          {btn(playing ? "Pause" : "Play", playing ? I.pause : I.play, () => send({ type: "toggle" }), false)}
          {btn("Fast forward (click again for faster)", I.ff, fastForward, state.speed > 1 && !state.slowMotion)}
          {btn("Previous frame", I.stepB, () => send({ type: "jump", to: "prevFrame" }))}
          {btn("Slow motion (click again for slower)", I.slow, slowMo, state.slowMotion && state.speed !== 0)}
          {btn("Next frame", I.stepF, () => send({ type: "jump", to: "nextFrame" }))}
          {btn("Previous lap", I.lapB, () => send({ type: "jump", to: "prevLap" }))}
          {btn(drawing ? "Stop drawing" : "Draw on screen", I.pen, () => coach.setDrawing(!drawing), drawing)}
          {btn("Next lap", I.lapF, () => send({ type: "jump", to: "nextLap" }))}
        </div>
        <div className="dash">
          <div className={"bars" + (pedals ? "" : " off")}>
            <div className="bar brake"><i style={{ height: (pedals && live ? live.brake * 100 : 0) + "%" }} /></div>
            <div className="bar thr"><i style={{ height: (pedals && live ? live.throttle * 100 : 0) + "%" }} /></div>
          </div>
          <div className="gear"><b>{gear}</b><span>{speed}</span><small>{kmh ? "KM/H" : "MPH"}</small></div>
        </div>
        <div className="gwrap">
          <Graph frames={frames} seconds={settings.graphAuto ? 0 : settings.windowSeconds} />
          {!pedals && <em>Pedals: only your own car</em>}
        </div>
      </div>

      <input className="seek" type="range" min={0} max={Math.max(1, state.frameEnd)} value={state.frame} aria-label="Replay position" onChange={(e) => send({ type: "seek", frame: Number(e.target.value) })} />

      <div className="hud-foot">
        <span className="nav"><button type="button" className="mini" aria-label="Previous car" onClick={() => cars.length && send({ type: "camera", carIdx: step(cars, state.camCarIdx, -1) })}><Icon d={I.prev} size={14} /></button><span>CAR</span><button type="button" className="mini" aria-label="Next car" onClick={() => cars.length && send({ type: "camera", carIdx: step(cars, state.camCarIdx, 1) })}><Icon d={I.next} size={14} /></button></span>
        <span className="nav"><button type="button" className="mini" aria-label="Previous camera" onClick={() => void cycleView(-1)}><Icon d={I.prev} size={14} /></button><span>{camera ? camera.name.toUpperCase() : "VIEW"}</span><button type="button" className="mini" aria-label="Next camera" onClick={() => void cycleView(1)}><Icon d={I.next} size={14} /></button></span>
        <button type="button" className="mini txt" onClick={() => send({ type: "jump", to: "prevIncident" })}>◂ INCIDENT</button>
        <button type="button" className="mini txt" onClick={() => send({ type: "jump", to: "nextIncident" })}>INCIDENT ▸</button>
        <span className="speedtag">{speedLabel}</span>
      </div>

      {drawing && (
        <div className="hud-draw">
          {TOOLS.map(([t, name]) => <button key={t} type="button" className={"mini txt" + (tool.tool === t ? " on" : "")} onClick={() => setTool({ tool: t })}>{name}</button>)}
          <span className="sws">{COLORS.map((c) => <button key={c} type="button" className={"sw" + (tool.color === c ? " on" : "")} style={{ background: c }} aria-label={c} onClick={() => setTool({ color: c })} />)}</span>
          <input type="range" min={2} max={18} value={tool.width} aria-label="Thickness" onChange={(e) => setTool({ width: Number(e.target.value) })} />
          <button type="button" className="mini txt" onClick={() => coach.drawAction("undo")}>Undo</button>
          <button type="button" className="mini txt" onClick={() => coach.drawAction("clear")}>Clear</button>
          <button type="button" className="mini txt on" onClick={() => coach.setDrawing(false)}>Done</button>
        </div>
      )}
      <div className="grip" title="Drag to resize" onPointerDown={grabDown} onPointerMove={grabMove} onPointerUp={grabUp} />
    </div>
  );
}
