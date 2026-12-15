/* A built-in simulator, so the app can be tried (and the screens checked) without iRacing running.
   It plays a looping 90 second lap with believable pedals. Created by Vznum. */
import type { CoachState, Command, Frame } from "./types";

const LAP_FRAMES = 90 * 60;
const CORNERS = [ { at: 0.1, len: 0.05, dir: 1 }, { at: 0.3, len: 0.06, dir: -1 }, { at: 0.52, len: 0.05, dir: 1 }, { at: 0.72, len: 0.07, dir: -1 }, { at: 0.9, len: 0.04, dir: 1 } ];
const smooth = (x: number) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };

/** The pedals and the wheel at a point of the lap (0..1) */
export function lapAt(p: number) {
  let throttle = 1, brake = 0, steer = 0, speed = 78;
  for (const c of CORNERS) {
    const x = (p - c.at) / c.len;
    if (x > -0.35 && x < 0) { brake = Math.max(brake, smooth((x + 0.35) / 0.12) * (1 - smooth((x + 0.12) / 0.12) * 0.8)); throttle = 0; speed -= 22 * smooth((x + 0.35) / 0.35); }
    if (x >= 0 && x <= 1.15) { steer = c.dir * Math.sin(Math.min(1, x) * Math.PI) * 0.6; throttle = Math.min(throttle, smooth((x - 0.25) / 0.9)); speed = 56 + 20 * smooth((x - 0.3) / 0.8); }
  }
  return { throttle, brake, steer, speed };
}

export class MockEngine {
  private t0 = Date.now();
  private timer: ReturnType<typeof setInterval> | null = null;
  private tick = 0;
  s: CoachState = {
    connected: false, simulated: true, track: "Simulated track", playerCarIdx: 0,
    drivers: [
      { carIdx: 0, number: "7", name: "You (simulated)", car: "Porsche 911 GT3 R (992)" },
      { carIdx: 1, number: "12", name: "Driver Two", car: "BMW M4 GT3 EVO" },
      { carIdx: 2, number: "33", name: "Driver Three", car: "Ferrari 296 GT3" },
      { carIdx: 3, number: "48", name: "Driver Four", car: "Lamborghini Huracán GT3 EVO" },
    ],
    cameras: [ { num: 1, name: "Nose" }, { num: 2, name: "Gearbox" }, { num: 3, name: "Roll Bar" }, { num: 4, name: "LF Susp" }, { num: 5, name: "Cockpit" }, { num: 6, name: "Chase" }, { num: 7, name: "Far Chase" }, { num: 8, name: "TV1" } ],
    isReplay: true, frame: 1200, frameEnd: LAP_FRAMES * 5, speed: 1, slowMotion: false, camCarIdx: 0, camGroup: 5, lap: 1, lastLap: 0, bestLap: 0,
  };
  constructor(private onState: (s: CoachState) => void, private onFrame: (f: Frame) => void) {}

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.step(), 1000 / 60);
  }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }

  private step() {
    const s = this.s;
    const rate = s.slowMotion ? (s.speed === 0 ? 0 : 1 / Math.abs(s.speed)) * Math.sign(s.speed) : s.speed;
    s.frame = Math.max(0, Math.min(s.frameEnd, s.frame + rate));
    if (s.frame >= s.frameEnd && rate > 0) s.speed = 0;
    const lapPct = (s.frame % LAP_FRAMES) / LAP_FRAMES;
    const own = s.camCarIdx === s.playerCarIdx;
    const shift = (s.camCarIdx * 0.013) % 1;
    const l = lapAt((lapPct + shift) % 1);
    const f: Frame = {
      t: Date.now() - this.t0, throttle: own ? l.throttle : 0, brake: own ? l.brake : 0, clutch: 0, steer: l.steer, speed: l.speed,
      gear: Math.max(2, Math.min(6, Math.round(l.speed / 14))), rpm: 4500 + l.speed * 55, lapPct, carIdx: s.camCarIdx, pedals: own,
    };
    s.lap = Math.floor(s.frame / LAP_FRAMES) + 1;
    s.lastLap = s.lap > 1 ? 90.2 + ((s.camCarIdx * 0.7 + s.lap * 0.31) % 1.4) : 0;
    s.bestLap = s.lap > 1 ? 89.6 + (s.camCarIdx * 0.5) : 0;
    this.onFrame(f);
    if (++this.tick % 6 === 0) this.onState({ ...s });
  }

  command(c: Command) {
    const s = this.s;
    switch (c.type) {
      case "pause": s.speed = 0; break;
      case "play": s.speed = 1; s.slowMotion = false; break;
      case "toggle": if (s.speed === 0) { s.speed = 1; s.slowMotion = false; } else s.speed = 0; break;
      case "speed": s.speed = c.speed; s.slowMotion = !!c.slow; break;
      case "seek": s.frame = Math.max(0, Math.min(s.frameEnd, c.frame)); break;
      case "jump": {
        const lap = Math.floor(s.frame / LAP_FRAMES);
        if (c.to === "start") s.frame = 0;
        else if (c.to === "end") s.frame = s.frameEnd;
        else if (c.to === "nextLap") s.frame = Math.min(s.frameEnd, (lap + 1) * LAP_FRAMES);
        else if (c.to === "prevLap") s.frame = Math.max(0, (s.frame % LAP_FRAMES > 120 ? lap : lap - 1) * LAP_FRAMES);
        else if (c.to === "nextFrame") s.frame = Math.min(s.frameEnd, s.frame + 1);
        else if (c.to === "prevFrame") s.frame = Math.max(0, s.frame - 1);
        else s.frame = Math.max(0, Math.min(s.frameEnd, s.frame + (c.to === "nextIncident" ? 1 : -1) * 600));
        break;
      }
      case "camera": if (c.carIdx !== undefined) s.camCarIdx = c.carIdx; if (c.group !== undefined) s.camGroup = c.group; break;
    }
    this.onState({ ...s });
  }
}
