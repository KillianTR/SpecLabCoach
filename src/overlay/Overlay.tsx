/* The transparent layer over iRacing: the coach's drawing and, if wanted, the inputs graph. */
import { useEffect, useRef, useState } from "react";
import { coach } from "../shared/bridge";
import { drawTraces } from "../shared/graph";
import { DEFAULT_SETTINGS, type AppSettings, type DrawSettings, type Frame, type Tool } from "../shared/types";

interface Shape { tool: Tool; color: string; width: number; pts: { x: number; y: number }[] }
const SIZES = { s: [320, 150], m: [480, 220], l: [900, 380] } as const;

function paint(ctx: CanvasRenderingContext2D, s: Shape) {
  const [a, b] = [s.pts[0], s.pts[s.pts.length - 1]];
  ctx.strokeStyle = s.color; ctx.fillStyle = s.color; ctx.lineWidth = s.width; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(0,0,0,0.65)"; ctx.shadowBlur = 8;
  ctx.beginPath();
  if (s.tool === "pen") {
    ctx.moveTo(a.x, a.y);
    for (let i = 1; i < s.pts.length - 1; i++) { const m = { x: (s.pts[i].x + s.pts[i + 1].x) / 2, y: (s.pts[i].y + s.pts[i + 1].y) / 2 }; ctx.quadraticCurveTo(s.pts[i].x, s.pts[i].y, m.x, m.y); }
    if (s.pts.length > 1) ctx.lineTo(b.x, b.y);
    ctx.stroke();
  } else if (s.tool === "line" || s.tool === "arrow") {
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    if (s.tool === "arrow" && (a.x !== b.x || a.y !== b.y)) {
      const ang = Math.atan2(b.y - a.y, b.x - a.x), len = 14 + s.width * 2;
      ctx.beginPath(); ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - len * Math.cos(ang - 0.45), b.y - len * Math.sin(ang - 0.45));
      ctx.lineTo(b.x - len * Math.cos(ang + 0.45), b.y - len * Math.sin(ang + 0.45));
      ctx.closePath(); ctx.fill();
    }
  } else if (s.tool === "rect") ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
  else { ctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, Math.PI * 2); ctx.stroke(); }
}

export function Overlay() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const shapes = useRef<Shape[]>([]);
  const current = useRef<Shape | null>(null);
  const tool = useRef<DrawSettings>({ tool: "pen", color: "#FACC15", width: 6 });
  const [drawing, setDrawing] = useState(false);
  const drawingRef = useRef(false);
  const hudRect = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const passing = useRef(false);
  drawingRef.current = drawing;
  useEffect(() => { passing.current = false; }, [drawing]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const frames = useRef<Frame[]>([]);
  const widget = useRef<HTMLCanvasElement>(null);

  const redraw = () => {
    const c = canvas.current; if (!c) return;
    const ctx = c.getContext("2d"); if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height);
    for (const s of shapes.current) paint(ctx, s);
    if (current.current) paint(ctx, current.current);
  };

  useEffect(() => {
    const resize = () => { const c = canvas.current; if (c) { c.width = window.innerWidth; c.height = window.innerHeight; redraw(); } };
    resize(); window.addEventListener("resize", resize);
    const offs = [
      coach.onDrawing(setDrawing), coach.onTool((d) => { tool.current = d; }),
      coach.onDrawAction((a) => { if (a === "undo") shapes.current.pop(); else shapes.current = []; redraw(); }),
      coach.onSettings(setSettings),
      coach.onFrame((f) => { const l = frames.current; l.push(f); const cut = f.t - 40000; while (l.length && l[0].t < cut) l.shift(); }),
    ];
    // while drawing the layer has the keyboard: Esc closes the drawing, Ctrl+Z goes back
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") coach.setDrawing(false);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { shapes.current.pop(); redraw(); }
    };
    window.addEventListener("keydown", key);
    // over the coach window the mouse belongs to it: the drawing layer lets it through
    const near = (e: MouseEvent) => {
      if (!drawingRef.current || current.current) return;
      const r = hudRect.current;
      const inside = !!r && e.clientX >= r.x && e.clientX <= r.x + r.w && e.clientY >= r.y && e.clientY <= r.y + r.h;
      if (inside !== passing.current) { passing.current = inside; coach.ui.overlayIgnore(inside); }
    };
    window.addEventListener("mousemove", near);
    const offRect = coach.ui.onHudRect((r) => { hudRect.current = r; });
    void coach.getSettings().then(setSettings);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("mousemove", near); offRect(); window.removeEventListener("resize", resize); offs.forEach((o) => o()); };
  }, []);

  // the inputs graph over the game
  useEffect(() => {
    if (!settings.overlayGraph) return;
    let raf = 0;
    const [w, h] = SIZES[settings.overlayGraphSize];
    const loop = () => {
      const c = widget.current;
      if (c) { c.width = w; c.height = h; const ctx = c.getContext("2d"); if (ctx) drawTraces(ctx, w, h, frames.current, settings.windowSeconds); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [settings.overlayGraph, settings.overlayGraphSize, settings.windowSeconds]);

  const pos = (e: React.PointerEvent) => ({ x: e.clientX, y: e.clientY });
  const down = (e: React.PointerEvent) => {
    if (!drawing) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    current.current = { ...tool.current, pts: [pos(e)] };
  };
  const move = (e: React.PointerEvent) => {
    const s = current.current; if (!s) return;
    if (s.tool === "pen") s.pts.push(pos(e)); else s.pts = [s.pts[0], pos(e)];
    redraw();
  };
  const up = () => { if (current.current) { if (current.current.pts.length > 0) shapes.current.push(current.current); current.current = null; redraw(); } };

  const [gw, gh] = SIZES[settings.overlayGraphSize];
  return (
    <>
      <canvas ref={canvas} className="draw" style={{ cursor: drawing ? "crosshair" : "default" }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onContextMenu={(e) => { e.preventDefault(); if (drawing) { shapes.current.pop(); redraw(); } }} />
      {settings.overlayGraph && <canvas ref={widget} className="widget" width={gw} height={gh} style={{ width: gw, height: gh }} />}
      {drawing && <><div className="ring" /><button type="button" className="exit" onClick={() => coach.setDrawing(false)}>Exit drawing<small>Esc</small></button></>}
    </>
  );
}
