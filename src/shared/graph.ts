/* Draws the pedal and wheel traces. The same drawing is used in the control window and over the game. Created by Vznum. */
import type { Frame } from "./types";

export const TRACE_COLORS = { throttle: "#2EF2A0", brake: "#FF4D5E", steer: "#FACC15", clutch: "#A1A1AD" };

export function drawTraces(ctx: CanvasRenderingContext2D, w: number, h: number, frames: Frame[], seconds: number, opts: { background?: boolean; labels?: boolean } = {}) {
  ctx.clearRect(0, 0, w, h);
  if (opts.background !== false) { ctx.fillStyle = "rgba(14,14,17,0.82)"; ctx.fillRect(0, 0, w, h); }
  const pad = 6, gw = w - pad * 2, gh = h - pad * 2;
  ctx.strokeStyle = "rgba(148,163,184,0.18)"; ctx.lineWidth = 1;
  ctx.beginPath();
  for (const y of [0, 0.25, 0.5, 0.75, 1]) { const yy = pad + gh * y; ctx.moveTo(pad, yy); ctx.lineTo(pad + gw, yy); }
  ctx.stroke();
  if (frames.length < 2) return;
  const end = frames[frames.length - 1].t, start = end - seconds * 1000;
  const x = (t: number) => pad + ((t - start) / (seconds * 1000)) * gw;
  const line = (get: (f: Frame) => number, color: string, width: number, fill = false) => {
    ctx.beginPath(); let first = true;
    for (const f of frames) { if (f.t < start) continue; const px = x(f.t), py = pad + gh * (1 - get(f)); if (first) { ctx.moveTo(px, py); first = false; } else ctx.lineTo(px, py); }
    if (fill) { ctx.save(); ctx.lineTo(x(end), pad + gh); ctx.lineTo(x(Math.max(start, frames[0].t)), pad + gh); ctx.closePath(); ctx.fillStyle = color + "22"; ctx.fill(); ctx.restore(); ctx.beginPath(); first = true; for (const f of frames) { if (f.t < start) continue; const px = x(f.t), py = pad + gh * (1 - get(f)); if (first) { ctx.moveTo(px, py); first = false; } else ctx.lineTo(px, py); } }
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = "round"; ctx.stroke();
  };
  const last = frames[frames.length - 1];
  line((f) => (f.steer + 1) / 2, TRACE_COLORS.steer, 1.6);
  if (last.pedals) { line((f) => f.brake, TRACE_COLORS.brake, 2.4, true); line((f) => f.throttle, TRACE_COLORS.throttle, 2.4, true); }
  if (opts.labels !== false) {
    ctx.font = "600 11px 'JetBrains Mono', monospace"; ctx.textBaseline = "top";
    let lx = pad + 6;
    for (const [name, color] of [["THROTTLE", TRACE_COLORS.throttle], ["BRAKE", TRACE_COLORS.brake], ["STEERING", TRACE_COLORS.steer]] as const) {
      ctx.fillStyle = color; ctx.fillText(name, lx, pad + 4); lx += ctx.measureText(name).width + 14;
    }
    if (!last.pedals) { ctx.fillStyle = "#A1A1AD"; ctx.fillText("PEDALS: ONLY THE DRIVER'S OWN CAR", pad + 6, pad + 20); }
  }
}
