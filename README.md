# SpecLab Coach

Internal tool for SpecLab coaches. It controls the iRacing replay, shows live inputs and lets the coach draw over the game. Windows only. Created by SpecLab Setups.

## Features (0.2.0)
- The coach window is a small overlay (like a game HUD): no minimize or maximize buttons. Drag it by the top bar, right click on it or on the taskbar icon for the options (maximize graph, settings, hide, quit).
- A launcher with the settings, shortcuts and tips. The SpecLab logo is the app icon.
- Lap number, last and best lap, and who is being followed (YOU or the driver).

- Replay: play/pause, rewind, fast forward, slow motion, frame step, previous/next lap and incident, seek bar.
- Camera: choose the car and the camera view.
- Telemetry: throttle, brake and steering graph, maximizable, optional copy over the game.
- Drawing over the game: pen, line, arrow, circle, box; colours, thickness, undo, clear.
- Simulator mode when iRacing is not running (for testing the interface).

## Run it (Windows)
1. Install Node.js 22 or newer.
2. `npm install`
3. `npm start` (with iRacing open) or `npm run mock` (simulator).

Installer: run the "Windows installer" workflow on GitHub (Actions) and download the artifact, or `npm run dist`.

## Publish an update (auto-update)
1. Change the version in `package.json` (and the two `version` lines at the top of `package-lock.json`).
2. Commit, push, then push a tag with the same number: `git tag v0.3.1 && git push origin v0.3.1`.
3. GitHub builds the installer and publishes it as a release. Installed copies check on start and every 4 hours, download it and ask to restart.

## Shortcuts (work inside iRacing)
Ctrl+Shift+D drawing on/off, +Z undo, +C clear, +Space play/pause, +Left/Right frame step, +Up faster, +Down slow motion.

## Known limits
- Pedals and steering are only available for the car being driven. In another driver's replay iRacing gives only partial data. To be tested with real sessions.
- Run iRacing in borderless/windowed mode so the overlay can appear on top.
