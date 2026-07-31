# S.K.Y.N.E.T

**A Cyberdyne Systems terminal for your desktop.** Real system telemetry — CPU,
memory, disks, network — rendered as a phosphor-red CRT overlay that lives on
your wallpaper, next to a spinning tactical Earth and a shell that takes orders.

[![build](https://github.com/Hikan-Teki/skynet-hud/actions/workflows/build.yml/badge.svg)](https://github.com/Hikan-Teki/skynet-hud/actions/workflows/build.yml)
[![license](https://img.shields.io/badge/license-MIT-red.svg)](LICENSE)
[![platform](https://img.shields.io/badge/platform-Windows%20x64-red.svg)](https://github.com/Hikan-Teki/skynet-hud/releases/latest)

🇹🇷 **[Türkçe belgeler için tıklayın →](README.tr.md)**

![SKYNET HUD](docs/screenshot.png)

---

## What this is

A desktop toy, built for looks first. It is not a system monitor that happens to
have a theme — it is a Terminator-era interface that happens to report the truth
about your machine.

The overlay covers your whole desktop but only the widgets themselves catch the
mouse. Everything between them is click-through, so your icons, your wallpaper
and every window behind it keep working exactly as before. Drag panels wherever
you like; they snap to screen edges and to each other, and the arrangement
survives a restart.

**Four modules:**

| Module | What it does |
|---|---|
| **Core** | Live clock, threat index derived from actual system load, and the Cyberdyne mark — click it to fire a sensor sweep |
| **System telemetry** | CPU and memory gauges, per-volume storage bars, a logarithmic network graph, process count, uptime |
| **Global threat assessment** | An orthographic Earth with real 110m coastlines and borders, tracked targets on real city coordinates, strike vectors, DEFCON readout |
| **Command prompt** | A shell with roughly thirty commands — some report real hardware, some are pure theatre |

Plus a boot sequence on launch, a red alert mode, an activity log that reacts to
real thresholds, and audio that is synthesised on the fly — no sound files ship
with the app.

## Download

Grab the latest `SKYNET-vX.Y.Z.exe` from the
**[Releases page](https://github.com/Hikan-Teki/skynet-hud/releases/latest)**.
It is portable: no installer, no registry keys, no admin rights. Run it and a
tray icon appears.

> **On the "is this a virus?" question.** Every published binary is built by
> [GitHub Actions](.github/workflows/build.yml) on a clean `windows-latest`
> runner, from the exact commit the release points at — nobody uploads an
> executable from a personal machine. Each release ships a `SHA256SUMS.txt`, and
> the same hash is printed in the build log, so you can verify the file you
> downloaded is the file CI produced:
>
> ```powershell
> Get-FileHash .\SKYNET-v2.1.6.exe -Algorithm SHA256
> ```
>
> The binary is **not code-signed** (certificates cost money), so Windows
> SmartScreen will show a blue warning on first run: *More info → Run anyway*.
> If you would rather not trust a stranger's build at all, the whole thing is
> five minutes of `npm` away — see [Build from source](#build-from-source).

## Controls

| Action | How |
|---|---|
| Show / hide the HUD | `Ctrl+Alt+S`, click the tray icon, or press `Esc` |
| Move a panel | Drag its title bar (snaps to edges and neighbours) |
| Toggle panels | Dock under the core widget: `TLM` `MAP` `CMD` `LOG` |
| Red alert | `ALT` on the dock — clears itself after 22 seconds |
| Audio on / off | `SND` on the dock |
| Always on top | `TOP` on the dock (off by default: the HUD sits on the desktop layer) |
| Quit | `PWR` on the dock, or tray menu → *Terminate* |
| Sensor sweep | Click the Cyberdyne triangle |

The tray menu also offers *Replay boot sequence*, *Reset layout* and, on
multi-monitor setups, a display picker.

## The shell

Type `help` for the full set. History with `↑`/`↓`, completion with `Tab`,
`Ctrl+L` to clear.

```
status      full system report      scan          global sensor sweep
sys         hardware inventory      hack <target> simulated infiltration
disk        storage utilisation     trace <host>  simulated route trace
net         interface counters      lock <name>   acquire a target lock
uptime      time since cold start   judgmentday   the primary directive
alert       toggle red alert        selfdestruct  ...ends in an abort
panels      show / hide / reset     find sarah connor
```

Nothing here touches your filesystem or sends a packet anywhere. `ping`, `trace`
and `hack` are theatre, and the app says so when you run them.

## What is real, what is fiction

**Real:** CPU load, memory usage, per-volume disk capacity and free space,
network throughput, process count, uptime, hostname, username, local IP, CPU
model and core count.

**Fiction:** the threat index (derived from real load, but it means nothing), the
tracked targets, the strike vectors, and every word Cyberdyne ever said.

CPU and memory come from Node's `os` module. Disk and network counters come from
a single long-lived PowerShell sidecar that emits one JSON line per second —
cheaper and quieter than re-spawning a process on every tick.

## Build from source

Requires [Node.js](https://nodejs.org/) 20 or newer on Windows.

```bash
git clone https://github.com/Hikan-Teki/skynet-hud.git
cd skynet-hud

npm install     # also bakes the world map + fonts into src/renderer
npm start       # run it
npm run dist    # -> dist/SKYNET-v2.1.6.exe (portable, ~85 MB)
```

`npm install` triggers `tools/build-assets.js`, which converts the world-atlas
TopoJSON into compact lon/lat rings and copies the woff2 font files in, so the
packaged app has no runtime dependencies and works fully offline.

To regenerate the application icon (Windows only, uses System.Drawing):

```powershell
powershell -File tools/make-icon.ps1
node tools/build-icon.js
```

## How it works

```
src/main/
  main.js        transparent full-desktop window, tray, click-through routing,
                 settings persistence, global hotkey
  telemetry.js   os metrics + PowerShell sidecar for disk/network counters
  preload.js     the only bridge between main and renderer (contextIsolation on)

src/renderer/
  index.html     panel markup
  css/           design tokens, CRT treatment, panel chrome
  js/            one file per module: boot, core, telemetry, threatmap,
                 terminal, activity, plus drag/audio/logo/util helpers
  data/          generated world geometry
  fonts/         generated font faces

tools/           asset + icon generators, capture/CDP dev helpers
```

The renderer reports whether the cursor is over a widget; the main process flips
`setIgnoreMouseEvents` accordingly. That one signal is what makes a full-screen
overlay behave like a handful of small desktop widgets.

All modules share a single `requestAnimationFrame` loop and a tiny event bus, so
a dozen animated canvases cost one tick, not a dozen.

## Credits

- World geometry: [world-atlas](https://github.com/topojson/world-atlas) (ISC)
- Fonts: VT323, Share Tech Mono, Orbitron (SIL OFL 1.1)
- Visual language: the classic S.K.Y.N.E.T Rainmeter desktops, and modern
  security-dashboard layouts

Licensed under the [MIT License](LICENSE). Terminator, Skynet and Cyberdyne
Systems are trademarks of their respective owners; this is an unofficial,
non-commercial fan project.
