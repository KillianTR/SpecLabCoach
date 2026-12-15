/* The launcher: settings, shortcuts and tips. The coach window itself is the HUD. Created by SpecLab Setups. */
import { useEffect, useState } from "react";
import { coach } from "../shared/bridge";
import markUrl from "../assets/mark.png";
import { useCoachState, useSettings } from "./hooks";

export function App() {
  const state = useCoachState();
  const [settings, setSettings] = useSettings();
  const [screens, setScreens] = useState<{ index: number; label: string }[]>([]);
  useEffect(() => { void coach.displays().then(setScreens); }, []);

  const status = !state ? { cls: "", text: "Starting…" } : state.connected ? { cls: "on", text: "iRacing connected" } : state.simulated ? { cls: "sim", text: "Simulated data (iRacing not running)" } : { cls: "", text: "Waiting for iRacing" };

  return (
    <div className="launcher">
      <header className="top titlebar">
        <div className="brand"><img src={markUrl} alt="" /><div><b>SPEC LAB</b><i>COACH</i></div></div>
        <span className={"status " + status.cls}>{status.text}</span>
        <span className="wbtns">
          <button type="button" aria-label="Minimize" onClick={() => coach.ui.minimize()}><svg width="12" height="12" viewBox="0 0 12 12"><path d="M2 9h8" stroke="currentColor" strokeWidth="1.6" /></svg></button>
          <button type="button" className="x" aria-label="Close" onClick={() => coach.ui.hideLauncher()}><svg width="12" height="12" viewBox="0 0 12 12"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.6" /></svg></button>
        </span>
      </header>
      <div className="launch-body">
        <section className="panel">
          <h2>Coach window</h2>
          <p className="hint" style={{ marginBottom: 10 }}>The small window over iRacing has the replay controls, the inputs graph and the drawing tools. Drag it by its top bar. Right click on it (or on the icon in the taskbar) for more options.</p>
          <div className="row"><button className="btn primary" onClick={() => coach.ui.toggleHud()}>Show / hide the window</button><button className="btn" onClick={() => coach.ui.big(true)}>Maximize graph</button><button className="btn" onClick={() => coach.ui.big(false)}>Normal size</button></div>
        </section>
        <section className="panel">
          <h2>Settings</h2>
          <div style={{ display: "grid", gap: 10 }}>
            <label className="f">Screen for drawing
              <select value={settings.display} onChange={(e) => setSettings({ display: Number(e.target.value) })}>{screens.map((s) => <option key={s.index} value={s.index}>{s.label}</option>)}</select>
            </label>
            <label className="f">Graph length
              <select value={settings.graphAuto ? "auto" : settings.windowSeconds} onChange={(e) => e.target.value === "auto" ? setSettings({ graphAuto: true }) : setSettings({ graphAuto: false, windowSeconds: Number(e.target.value) })}><option value="auto">Auto (follows the window size)</option>{[6, 12, 20, 30].map((n) => <option key={n} value={n}>{n} seconds</option>)}</select>
            </label>
            <label className="f">Units
              <select value={settings.units} onChange={(e) => setSettings({ units: e.target.value as "kmh" | "mph" })}><option value="kmh">km/h</option><option value="mph">mph</option></select>
            </label>
          </div>
        </section>
        <section className="panel">
          <h2>Shortcuts (work inside iRacing)</h2>
          <p className="keys"><b>Ctrl+Shift+D</b> drawing on / off<br /><b>Ctrl+Shift+Z</b> undo · <b>Ctrl+Shift+C</b> clear drawings<br /><b>Ctrl+Shift+Space</b> play / pause<br /><b>Ctrl+Shift+← →</b> frame by frame<br /><b>Ctrl+Shift+↑</b> 2x · <b>Ctrl+Shift+↓</b> slow motion</p>
        </section>
        <section className="panel">
          <h2>Tips</h2>
          <ul className="tips">
            <li>Run iRacing in borderless or windowed mode so this window can stay on top.</li>
            <li>The pedals are only available for the car being driven. In another driver's replay iRacing sends only some data.</li>
            <li>While drawing is on, the mouse draws over the game. Turn it off (Ctrl+Shift+D) to click in iRacing again.</li>
            <li>While drawing: right click undoes the last line, Esc closes the drawing and Clear removes everything.</li>
            <li>Drag the bottom right corner of the coach window to make it bigger or smaller; the graph shows more or fewer seconds by itself.</li>
            <li>Double click the top bar to maximize the graph and again to go back.</li>
            <li>Click rewind, fast forward or slow motion again to change the speed.</li>
          </ul>
        </section>
        <div className="row" style={{ justifyContent: "space-between" }}><span className="hint">SpecLab Coach {coach.ui.version} · <button type="button" className="linkbtn" onClick={() => coach.ui.openSite()}>Created by SpecLab Setups</button></span><button className="btn" onClick={() => coach.ui.quit()}>Quit</button></div>
      </div>
    </div>
  );
}
