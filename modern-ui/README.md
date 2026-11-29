# QLC+ Modern UI

A from-scratch, modern replacement for the built-in QLC+ web interface. Same engine, same websocket
protocol, new look: a flat "pro console" design (dark by default, light optional), responsive from phone to desktop,
touch-friendly faders, per-widget output **mute / solo**, and no build step or third-party dependencies.
The look and the editing conventions are defined in [DESIGN.md](DESIGN.md) and shared with the patched native app.

| Page | File | What it does |
| --- | --- | --- |
| **Control** | `public/index.html` | The Virtual Console: buttons, sliders & knobs, XY pads (including the **Floor control** mode), speed dials, cue lists, frames (multi-page & solo), clocks, audio triggers, RGB-matrix controls. Scales to fit any screen. |
| **Fixtures** | `public/fixtures.html` | The patch from QLC+'s fixture info API: a list (every fixture once, groups as tags) or one section per group, a filter box and group chips. Each fixture shows model, mode, universe and address range, and warns when it overlaps another fixture or runs past channel 512. Expand it to see its channels as live bars (polled at 4 Hz, only while visible), click a bar to set it, click the value to type it (`128`, `50%`, `full`), x releases it (undoable). Tick several fixtures and set one channel on all of them from the bar that appears (by number, or by name such as *Dimmer*), which is the keypad's `OF` with the mouse. Without the info API it explains why and offers *Load .qxw* like the keypad. |
| **Simple Desk** | `public/desk.html` | One fader per DMX channel, per universe, paged, with release buttons. Click a value to type it. *Reset universe* asks first and can be undone for 8 s. |
| **Keypad** | `public/keypad.html` | Console-style commands (`1 THRU 8 AT 100`, `5 AT % 50`, `1 OF 1 THRU 8 AT % 50`, `3 +% 20`…) with fixture addressing. See *Keypad* below. |
| **Functions** | `public/functions.html` | Start/stop any function (documented API, <https://www.qlcplus.org/Test_Web_API.html>), type filter chips with counts, a *Running* filter, live running/stopped state and **Stop all** (undoable). |
| **Settings** | `public/settings.html` | Universe input/output/feedback/profile routing, passthrough, audio devices, project and fixture upload, as label : control rows. Changes apply immediately. |

Every page has the same shell: top bar (brand, nav as icon + label tabs, global controls, theme, connection status), a toolbar row for
the page's own controls, then the content. Under 720 px the nav becomes a bottom tab bar.

### Safety strip, command palette, shortcuts

* **Blackout** and **Stop all** sit in the top bar of every page. Blackout is a toggle (the bar gets a red underline while it is on, and every client follows when someone else changes it);
  Stop all stops every running function. Both need the patched QLC+ for the one-call versions (`qlcplus-patch/safety-api.patch`); on a stock QLC+ Blackout is disabled
  and Stop all falls back to stopping the running functions one by one.
* **Command palette**: `Ctrl+K` or `/` on any page. Jump to a page, start/stop a function, open a fixture, switch Virtual Console page or Simple Desk universe, mute all / clear,
  Blackout, Stop all, change theme. Type to filter, arrows and Enter to run, Esc to close.
* `?` shows every shortcut. `g` then `c` / `f` / `d` / `k` / `u` / `s` goes to Control / Fixtures / Simple Desk / Keypad / Functions / Settings.

### Output mute / solo

On a QLC+ built with the mute/solo patch every Virtual Console widget (including frames) gets two corner buttons: **M** cuts that widget's output
(it writes no DMX, starts no functions and ignores input), **S** solos it (everything else is silenced). A silenced widget is dimmed with a
diagonal hatch. *Mute all* and *Clear* in the top bar act on every widget. Muting a frame silences its children; soloing a widget keeps its
parent frames live. The state is runtime only, not saved in the .qxw. With an unpatched QLC+ the controls are hidden.

## Built into QLC+ (no Node needed)

The patched QLC+ serves this interface itself, on the same port as its websocket. Start QLC+ and open **<http://localhost:9999/>** (or
`http://<this computer>:9999/` from a phone). The original pages stay available at the same address:

| Address | What |
| --- | --- |
| `/` and the pages above | this interface |
| `/config` | the original QLC+ settings page (the *Original page* button in Settings) |
| `/simpleDesk` | the original Simple Desk page |
| `/classic` | the original Virtual Console page (and `/classic/<file>` for its files) |

The files are read from `Web\modern-ui` next to `qlcplus5.exe` on every request, so editing one and reloading is enough. To serve a working copy instead
(the `public` folder of this project, say), set the environment variable `QLCPLUS_MODERN_UI` to it before starting QLC+. Without an `index.html` in the folder the
original page is served at `/`, as in stock QLC+. The two calls the interface used to ask `server.js` (`/__status`, `/__fixtures`) are answered by the
application from the open project. The code is in `webaccess/src/webaccessbase.cpp` (`handleModernUiRequest`), part of `qlcplus-patch/all-changes.patch`.

`server.js` still works as before (it serves `public` and forwards the rest to a QLC+ web server), for a stock QLC+ or another computer.

### Installer and portable zip

`installer\build-installer.ps1` stages a clean copy of the patched application with this interface, the custom fixture definitions (COB SPOT 80,
MOVILED BEAM 150) and the example project, and builds, in `dist`:

* `QLC+_Modern_<version>_Setup.exe`: an NSIS installer for the current user (no administrator). Optional parts: Start menu shortcuts (including one to the web
  interface), desktop shortcut, `.qxw`/`.qxf` association (what it replaces is given back on uninstall), example project. For scripted installs:
  `Setup.exe /S /NOASSOC /NOSTART /NODESKTOP /NOEXAMPLE /D=C:\Where\To\Install` (`/D=` last). It asks to close QLC+ first, and the uninstaller removes
  only what it installed (projects, user fixtures and settings stay).
* `QLC+_Modern_<version>_portable.zip`: the same folder to unzip anywhere and run.

```powershell
powershell -File installer\build-installer.ps1                  # installed copy + the build in C:\qlcbuild\build
powershell -File installer\build-installer.ps1 -NoOverlay       # use the exe/dll found in the application folder as they are
```

It needs NSIS (`makensis`, found in `Program Files (x86)\NSIS`, on the PATH, or in w64devkit) and no other tools. The fixture definitions are taken from
`%USERPROFILE%\QLC+\Fixtures` (the copies the application really loads), else from `stage-config`.

## Releases, updates and how this repository is built

This folder lives in the QLC+ source tree (`modern-ui/` of https://github.com/Krotom/qlcplus); the application serves `modern-ui/public` itself
(installed as `Web/modern-ui`, see *Built into QLC+* below).

* **CI** (`.github/workflows/ci.yml`, every push to `main` and every pull request): the logic tests (`_logic-tests.yml`: both keypad parsers against the same cases and
  against each other, the update decisions, the passthrough and floor math), then `_build.yml`: Linux (build, the QLC+ unit tests, AppImage), Windows (build, NSIS installer and portable zip
  made by `installer/build-installer.ps1`) and macOS (build, DMG). The packages are kept as workflow artifacts.
* **Release** (`.github/workflows/release.yml`): push a tag that matches `modern-ui/VERSION` (`5.4.0-modern.2` -> `v5.4.0-modern.2`). Same builds, then a GitHub release with
  `QLC+_Modern_<version>_Setup.exe`, `..._portable.zip`, `..._x86_64.AppImage`, `..._macos.dmg` and `SHA256SUMS`. The version number is
  the QLC+ version the work is based on plus `-modern.N` for the build on top of it. The packages are not code signed (macOS signing and notarization switch on when the repository has the
  `MACOS_*` secrets used in `_build.yml`).
* **Update check** (`qmlui/updatechecker.cpp`, decisions in `engine/src/updatemath.h`, tests in `qlcplus-patch/updatemath-test.cpp`): once a day after the start the application asks
  `api.github.com/repos/Krotom/qlcplus/releases/latest` (only that; GitHub sees the IP address and the user agent `QLCPlus-Modern/<version>`). A newer release shows an **Update** chip in the top bar and a dialog
  with the release notes. On Windows the dialog can download the installer, check its size and SHA-256 against `SHA256SUMS` of the same release, and start it (it asks to close QLC+; nothing runs
  silently). On Linux and macOS it opens the release page. *Skip this version* hides a release, the checkbox in the dialog (or the environment variable `QLCPLUS_NO_UPDATE_CHECK`) turns the check off,
  *Actions → Check for updates...* asks at once. For tests the API address can be changed with `QLCPLUS_UPDATE_API=http://127.0.0.1:<port>` (a mock of the release API).
* **Keeping up with upstream QLC+:**

```bash
git remote add upstream https://github.com/mcallegari/qlcplus.git    # once
git fetch upstream
git merge upstream/master          # resolve conflicts (search boxes, virtualconsole.h were the last ones), build, test
```

  Upstream's own workflow (`.github/workflows/build.yml`) is not part of this repository: its jobs were the model for `_build.yml`.

## Run it

Requires [Node.js](https://nodejs.org) 16 or newer. Nothing to install.

```bash
# 1. start QLC+ with its web server enabled   (qlcplus --web, default port 9999)
# 2. then, in this folder:
node server.js                      # → http://localhost:8080
```

Windows: double-click `start.bat`. macOS/Linux: `./start.sh`.

Options (all optional):

```bash
node server.js --qlc http://192.168.1.20:9999   # QLC+ running on another machine
node server.js --port 3000                       # different port
node server.js --host 127.0.0.1                  # only reachable from this computer
node server.js --project C:/shows/gig.qxw        # fixture patch for the keypad's OF command (see below)
```

By default the server listens on all interfaces, so tablets and phones on the same network can open
`http://<this-computer-ip>:8080` (the address is printed on start-up). Like the stock QLC+ web UI, there is
no authentication — only run it on networks you trust.

### Keypad

| Command | Effect |
| --- | --- |
| `5 AT 128` | channel 5 to 128 |
| `5 AT % 50` (or `5 AT 50 %`) | `%` means percent of 255, so 50 % = 128 |
| `1 THRU 8 AT FULL` / `ZERO` | channels 1–8 to 255 / 0 |
| `1 THRU 8 AT 0 THRU 255` | linear ramp (also `AT % 0 THRU % 100`) |
| `1 THRU 9 BY 2 AT 200` | every second channel |
| `1 AND 5 AND 9 AT FULL` | `AND` picks specific channels; mix with ranges: `1 THRU 4 AND 9 AND 12 THRU 14 AT % 50` |
| `1 OF 1 AND 3 AND 5 THRU 8 AT % 50` | `AND` works for fixtures too (channel 1 of fixtures 1, 3 and 5–8) |
| `1 AND 2 AND 3 OF 1 AT 50 AND 70` | `AND` after `AT` is a value list, assigned to the selected channels in the order typed; the last value repeats for the rest (channel 1 = 50, channels 2 and 3 = 70). With several fixtures every fixture gets the same list. Values can be `FULL`, `ZERO` or `% n`; `+`, `−` and `%`-steps can't be mixed in |
| `3 +% 20` / `3 -% 20` / `3 + 10` | relative to the channel's current value |
| `1 OF 1 THRU 8 AT % 50` | channel 1 of fixtures 1–8 to 128 |
| `1 THRU 3 OF 2 AT FULL` | channels 1–3 of fixture 2 |
| `AT ZERO` | re-use the target of the previous command |

**What it refuses.** A command is checked as a whole and an error changes nothing, so a half typed command can't write anything: `5` or `1 THRU 8` alone (no action, they used to write 0),
`5 AT`, a trailing `THRU` / `BY` / `OF` / `AND` / `+` / `%`, two numbers in a row (`1 2`, it needs `THRU`, `BY` or `AND`), channel or fixture `0`, `BY 0`, `AT 5 5`, `AT FULL 5`,
an `OF` after `AT` or used twice, a `%` that has no value, and any word it does not know (`5.5`, `-5`, `0x10`). `8 THRU 1` is read as `1 THRU 8`, a channel named twice is written once,
values are limited to 0-255 (percent to 100) with a note, channels go up to 512 (larger numbers are skipped with a note, they do not make a long loop), and a command can be 500 characters and 8192 writes at most.
A refused command stays in the box so it can be corrected. `AT ZERO` / `+% 10` with no channels typed work on the channels of the last command that named some (and `+% 10` is relative, as typed).
The grammar is one pure module, `public/assets/js/keypad-parser.js`, and the native Simple Desk keypad runs the same rules (`engine/src/keypadmath.h` in the QLC+ source, see `qlcplus-patch/README.md`).
Both are checked against the same list of cases and against each other:

```bash
node dev/test-keypad.mjs                       # qlcplus-patch/keypad-cases.txt against the web parser
node dev/fuzz-keypad.mjs gen 30000 work/fuzz-commands.txt work/fuzz-web.txt   # random commands and the web answers
# then qlcplus-patch/keypad-fuzz.cpp gives the native answers (build line in its header), and
node dev/fuzz-keypad.mjs check work/fuzz-web.txt work/fuzz-native.txt
```

Plain channel numbers address the universe chosen at the top; `OF` uses each fixture's own universe and address.
Fixture numbers are the position in QLC+'s fixture list (order added). The channel must come **before** `OF`.

**Where the fixture list comes from.** QLC+'s web interface (websocket and HTTP) has no fixture query — probed on QLC+ 5.3: every
`getFixture…` call returns an empty reply. Port 9998 is QLC+'s app-to-app network link (binary, not HTTP/websocket), so it isn't usable
from a browser either. The workspace file (`.qxw`) does contain the full patch, so the list is read from there, whichever of these you use:

1. `node server.js --project path/to/workspace.qxw` — read at start-up and again every time the file is saved (best for live use).
2. Load the project with this UI's **Load project** button — the upload passes through `server.js`, which reads the patch from it.
3. Keypad → Fixtures → **Load .qxw** (also works without `server.js`; the result is then kept in the browser).

The last result is cached in `.fixtures-cache.json` next to `server.js`. Until fixtures exist, `OF` replies with a hint instead of sending anything.

**Live list from QLC+ (optional patch).** `qlcplus-patch/info-api.patch` adds read-only fixture/universe calls to QLC+'s own web server
(see `qlcplus-patch/README.md`). When the connected QLC+ has them, the keypad uses them automatically — the panel then says
"From QLC+ (live)", the list is re-read on every `OF` command, and no workspace file is needed. Stock builds keep using the `.qxw` route.

### What `server.js` does

It serves `public/` and forwards everything else — `/vc.json`, the `/qlcplusWS` websocket, `/config`,
`/loadProject`, `/loadFixture`, `/qrc/*` — to QLC+. That keeps the browser on a single origin, so no CORS
problems. It also learns the fixture patch (above) and serves it at `GET /__fixtures`. It has no dependencies, and can be replaced by nginx/Caddy (serve `public/`, proxy
the rest including websocket upgrades) if you prefer.

## Distribute it

Zip this folder and send it. That is the whole install. `public/` is plain static files.

## Develop / demo without QLC+

```bash
node dev/mock-qlc.js            # fake QLC+ on :9998 with a demo project using every widget type
node server.js --qlc http://localhost:9998
```

## Protocol cheat-sheet (as used by this UI)

Websocket `ws://<host>/qlcplusWS`, text frames, fields separated by `|`.

| Direction | Message | Meaning |
| --- | --- | --- |
| → | `<id>\|<0-255>` | Set a button/slider/audio-trigger value |
| → | `<id>\|<COMMAND>\|args` | Widget commands: `XYPAD`, `PLAY`/`STOP`/`NEXT`/`PREV`/`STEP`, `SPEED_TIME`, `SPEED_FACTOR`, `MATRIX_SLIDER`, `CLOCK_PLAY`, `PAGE`, `COLLAPSE`, `FRAME_DISABLE`, `CNG_PRESET`, … |
| → | `<id>\|XYPAD_FLOOR\|<x>\|<y>\|<z>` | XY pad in floor mode: aim at a stage point, in metres (x width, y height, z depth). Needs the patched QLC+ (`qlcplus-patch/floor-control.patch`); ignored for pads that are not in floor mode |
| ← | `<id>\|XYPAD_FLOOR\|<on>\|<x>\|<y>\|<z>\|<sizeX>\|<sizeZ>` | Floor target changed, or floor mode switched in QLC+; the stage size travels along |
| → | `<id>\|WIDGET_MUTE\|<0\|1>` / `<id>\|WIDGET_SOLO\|<0\|1>` | Output mute / solo of one widget (needs the mute/solo QLC+ patch) |
| → | `VC_MUTE_ALL\|<0\|1>` | `1` mutes every widget, `0` clears all mute and solo flags |
| ← | `<id>\|WIDGET_STATE\|<muted>\|<solo>\|<silenced>` | A widget's flags or effective (silenced) state changed; `/vc.json` carries the same three booleans per widget |
| → | `VC_PAGE\|<n>` | Switch Virtual Console page |
| → | `CH\|<absolute channel>\|<0-255>` | Simple Desk channel (universe 2 starts at 513) |
| → | `QLC+API\|getChannelsValues\|<uni>\|<first>\|<count>` | Read DMX values |
| → | `QLC+API\|sdResetChannel\|<abs>` / `sdResetUniverse\|<uni>` | Release Simple Desk overrides |
| → | `QLC+API\|getBlackout` / `setBlackout\|0/1` | Blackout state (`0`/`1`; patched QLC+). Every client also receives `QLC+API\|getBlackout\|<state>` when it changes |
| → | `QLC+API\|stopAllFunctions` | Stop every running function, answers `ok` (patched QLC+) |
| → | `QLC+API\|getFixturesList` / `getFixtureInfo\|id` / `getFixtureChannels\|id` / `getFixtureGroupsList` | The patch, used by the Fixtures page and the keypad (patched QLC+) |
| → | `QLC+IO\|INPUT/OUTPUT/FB/PROFILE/PASSTHROUGH\|<uni>\|<value>` | Universe routing |
| → | `QLC+API\|getFunctionsList` / `getFunctionType\|id` / `getFunctionStatus\|id` / `setFunctionStatus\|id\|0/1` | Functions |
| ← | `<id>\|BUTTON\|<state>`, `<id>\|SLIDER\|<v>\|<display>`, `<id>\|CUE_STATE\|…`, `<id>\|SPEED_STATE\|…`, … | State pushed by QLC+ |

The Virtual Console layout itself is fetched as JSON from `GET /vc.json`.

The mock server (`node dev/mock-qlc.js 9998`, then `node server.js --qlc http://localhost:9998 --port 8082`) implements the full
silencing rule (ancestors, solo, descendants) so the UI can be tried without QLC+; add `--stock` to the mock to behave like an unpatched QLC+.

## Notes

* Widget colours: project files mostly store the default grey. By default those greys take the theme
  (so the UI looks consistent) while custom colours are kept as-is. The sun icon on the Control page switches
  to exact project colours.
* The UI does not need QLC+'s own static files, apart from the optional Roboto Condensed font (`/qrc/…`)
  that projects reference — it falls back to a system font if QLC+ isn't there.
* Licence: the code here is new; the protocol is QLC+'s (Apache-2.0).
