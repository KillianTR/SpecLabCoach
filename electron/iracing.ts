/* Reads iRacing through the official SDK (shared memory) and sends it replay commands.
   Windows only. When iRacing is not running, or the SDK cannot load, the simulator takes over. Created by Vznum. */
import { MockEngine } from "../src/shared/mock";
import type { CameraGroup, CoachState, Command, Driver, Frame } from "../src/shared/types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Sdk = any;

export class Engine {
  private sdk: Sdk = null;
  private Enums: Sdk = null;
  private mock: MockEngine;
  private live = false;
  private loop: ReturnType<typeof setTimeout> | null = null;
  private poll: ReturnType<typeof setInterval> | null = null;
  private t0 = Date.now();
  private sessionTick = 0;
  private forceMock = process.env.COACH_MOCK === "1";
  private s: CoachState = { connected: false, simulated: false, track: "", playerCarIdx: 0, drivers: [], cameras: [], isReplay: false, frame: 0, frameEnd: 0, speed: 0, slowMotion: false, camCarIdx: 0, camGroup: 0, lap: 0, lastLap: 0, bestLap: 0 };

  constructor(private onState: (s: CoachState) => void, private onFrame: (f: Frame) => void) {
    this.mock = new MockEngine((s) => { if (!this.live) this.onState(s); }, (f) => { if (!this.live) this.onFrame(f); });
  }

  async start() {
    this.mock.start();
    if (this.forceMock) return;
    try {
      this.Enums = await import("irsdk-node");
    } catch (e) {
      console.warn("iRacing SDK could not be loaded (normal outside Windows):", (e as Error).message);
      return;
    }
    // look for the simulator every 2 seconds until it is running
    this.poll = setInterval(() => void this.connect(), 2000);
    void this.connect();
  }

  stop() {
    if (this.poll) clearInterval(this.poll);
    if (this.loop) clearTimeout(this.loop);
    try { this.sdk?.stopSDK?.(); } catch { /* already stopped */ }
    this.mock.stop();
  }

  private async connect() {
    if (this.live || !this.Enums) return;
    try {
      if (!(await this.Enums.IRacingSDK.IsSimRunning())) return;
      this.sdk = new this.Enums.IRacingSDK({ autoEnableTelemetry: true });
      this.sdk.startSDK();
      this.live = true;
      this.sessionTick = 0;
      this.run();
    } catch (e) {
      console.warn("Could not connect to iRacing:", (e as Error).message);
      this.live = false;
    }
  }

  private idle = 0;
  private run() {
    const sdk = this.sdk;
    if (!sdk || !this.live) return;
    if (sdk.waitForData(16)) {
      this.idle = 0;
      try { this.read(); } catch (e) { console.warn("read error:", (e as Error).message); }
    } else if (++this.idle > 180) {
      // about three seconds without data: has iRacing been closed?
      this.idle = 0;
      void this.Enums.IRacingSDK.IsSimRunning().then((running: boolean) => { if (!running) this.disconnect(); });
    }
    this.loop = setTimeout(() => this.run(), 0);
  }

  private disconnect() {
    try { this.sdk?.stopSDK?.(); } catch { /* ignore */ }
    this.sdk = null; this.live = false;
    this.onState({ ...this.mock.s });
  }

  private val(t: Record<string, { value: unknown[] } | undefined>, name: string, idx = 0): number {
    const v = t[name]?.value?.[idx];
    return typeof v === "number" ? v : typeof v === "boolean" ? (v ? 1 : 0) : 0;
  }

  private read() {
    const t = this.sdk.getTelemetry() as Record<string, { value: unknown[] } | undefined>;
    const s = this.s;
    s.connected = true; s.simulated = false;
    s.playerCarIdx = this.val(t, "PlayerCarIdx");
    s.camCarIdx = this.val(t, "CamCarIdx");
    s.camGroup = this.val(t, "CamGroupNumber");
    s.isReplay = this.val(t, "IsReplayPlaying") === 1;
    s.frame = this.val(t, "ReplayFrameNum");
    s.frameEnd = this.val(t, "ReplayFrameNumEnd");
    s.speed = this.val(t, "ReplayPlaySpeed");
    s.slowMotion = this.val(t, "ReplayPlaySlowMotion") === 1;
    const car = s.camCarIdx, own = car === s.playerCarIdx;
    s.lap = Math.max(0, this.val(t, "CarIdxLap", car));
    s.lastLap = Math.max(0, this.val(t, "CarIdxLastLapTime", car));
    s.bestLap = Math.max(0, this.val(t, "CarIdxBestLapTime", car));
    const f: Frame = {
      t: Date.now() - this.t0,
      throttle: own ? this.val(t, "Throttle") : 0,
      brake: own ? this.val(t, "Brake") : 0,
      clutch: own ? 1 - this.val(t, "Clutch") : 0,
      steer: own ? Math.max(-1, Math.min(1, -this.val(t, "SteeringWheelAngle") / Math.max(0.5, this.val(t, "SteeringWheelAngleMax") || 4))) : Math.max(-1, Math.min(1, -this.val(t, "CarIdxSteer", car) / 4)),
      speed: own ? this.val(t, "Speed") : 0,
      gear: own ? this.val(t, "Gear") : this.val(t, "CarIdxGear", car),
      rpm: own ? this.val(t, "RPM") : this.val(t, "CarIdxRPM", car),
      lapPct: this.val(t, "CarIdxLapDistPct", car), carIdx: car, pedals: own,
    };
    this.onFrame(f);
    // names, cameras and the track change rarely: read them about twice a second
    if (this.sessionTick++ % 30 === 0) this.readSession();
    if (this.sessionTick % 6 === 0) this.onState({ ...s });
  }

  private readSession() {
    const sdk = this.sdk;
    const weekend = sdk.getWeekendInfo?.(), drivers = sdk.getDriverInfo?.(), cams = sdk.getCameraInfo?.();
    if (weekend) this.s.track = String(weekend.TrackDisplayName ?? weekend.TrackName ?? "");
    if (drivers?.Drivers) {
      this.s.drivers = (drivers.Drivers as Array<Record<string, unknown>>)
        .filter((d) => Number(d.IsSpectator ?? 0) === 0 && Number(d.CarIsPaceCar ?? 0) === 0)
        .map((d): Driver => ({ carIdx: Number(d.CarIdx), number: String(d.CarNumber ?? ""), name: String(d.UserName ?? ""), car: String(d.CarScreenName ?? "") }));
    }
    if (cams?.Groups) this.s.cameras = (cams.Groups as Array<Record<string, unknown>>).map((g): CameraGroup => ({ num: Number(g.GroupNum), name: String(g.GroupName ?? "") }));
  }

  command(c: Command) {
    if (!this.live || !this.sdk || !this.Enums) return this.mock.command(c);
    const sdk = this.sdk, E = this.Enums, s = this.s;
    switch (c.type) {
      case "pause": return sdk.changeReplaySpeed(0, false);
      case "play": return sdk.changeReplaySpeed(1, false);
      case "toggle": return sdk.changeReplaySpeed(s.speed === 0 ? 1 : 0, false);
      case "speed": return sdk.changeReplaySpeed(c.speed, !!c.slow);
      case "seek": return sdk.changeReplayPosition(E.ReplayPositionCommand.Begin, Math.max(0, Math.round(c.frame)));
      case "jump": {
        const m = E.ReplaySearchCommand;
        if (c.to === "start") return sdk.searchReplay(m.ToStart);
        if (c.to === "end") return sdk.searchReplay(m.ToEnd);
        const map = { prevLap: m.PrevLap, nextLap: m.NextLap, prevFrame: m.PrevFrame, nextFrame: m.NextFrame, prevIncident: m.PrevIncident, nextIncident: m.NextIncident } as const;
        return sdk.searchReplay(map[c.to]);
      }
      case "camera": {
        const driver = c.carIdx ?? s.camCarIdx, group = c.group ?? s.camGroup;
        const d = s.drivers.find((x) => x.carIdx === driver);
        const num = d ? Number(d.number) : -1;      // the camera is switched by car NUMBER
        return sdk.changeCameraNumber(Number.isFinite(num) ? num : -1, group, 0);
      }
    }
  }
}
