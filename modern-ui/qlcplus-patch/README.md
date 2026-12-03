> **Note.** This file was written when the work was a set of patches on top of QLC+ master. The changes are now ordinary commits of this repository, so the `git apply` instructions
> and the patch files they mention do not apply any more (the patches are not in the repository); the descriptions, the test results and the notes about what is not tried still hold.
> The test programs run in CI (`.github/workflows/_logic-tests.yml`); the commands in this file are run from the root of the source tree, with `modern-ui/qlcplus-patch/` in front of the file names.

# QLC+ "info API" patch

Adds read-only websocket calls to QLC+'s web server so UIs can discover the project layout. Against QLC+ master
(`28cf5cac8`); touches `webaccess/src/webaccessbase.{h,cpp}` plus a one-line hook in each of `webaccess.cpp` (classic UI)
and `webaccess-qml.cpp` (QLC+ 5 QML UI). 163 added lines, nothing removed or changed.

```bash
cd qlcplus
git apply --whitespace=nowarn /path/to/qlcplus-modern-ui/qlcplus-patch/info-api.patch
cmake -S . -B build -G Ninja -Dqmlui=ON      # -Dqmlui=ON for QLC+ 5, omit for the classic UI
cmake --build build
```

## Status

Built and tested (QLC+ 5 QML UI, Qt 6.10.2 MinGW 13.1, Windows):

* Compiles cleanly under the project's own `-Werror -Wall -Wextra`.
* Run against a test workspace (3 generic dimmer fixtures on universes 1–2 plus one fixture group), every call above returned the
  expected payload, including `|` in a fixture name being sent as `/`, unpatched addresses giving `-1|0`, and unknown ids giving an
  empty payload. Existing calls (`getFunctionsNumber`, `getChannelsValues`, unknown-call echo) behave as before.
* End to end: the keypad's `1 OF 1 THRU 3 AT % 50` driven by the live `getFixturesList` wrote 128 to channels 1 and 5 (universe 1)
  and channel 10 (universe 2).
* **Not covered:** the classic (non-QML) UI. It gets the same shared function through a matching one-line hook in `webaccess.cpp`,
  but only the `-Dqmlui=ON` configuration was compiled.

### Windows build recipe that worked

Same as the project's CI (`.github/workflows/build.yml`): Qt 6.10.2 `win64_mingw` with modules `qt3d qtimageformats qtmultimedia
qtserialport qtwebsockets` (via `aqtinstall`), Qt's MinGW 13.1 tool, and from MSYS2 mingw64: `libmad libsndfile flac fftw pkgconf`.

```bat
set PATH=<Qt>\Tools\mingw1310_64\bin;C:\Program Files\CMake\bin;C:\msys64\mingw64\bin;%PATH%
set PKG_CONFIG=C:/msys64/mingw64/bin/pkgconf.exe
set PKG_CONFIG_PATH=C:/msys64/mingw64/lib/pkgconfig
cmake -S qlcplus -B build -G Ninja -DCMAKE_BUILD_TYPE=Release -DCMAKE_C_COMPILER=gcc -DCMAKE_CXX_COMPILER=g++ ^
      -DCMAKE_PREFIX_PATH=<Qt>/6.10.2/mingw_64/lib/cmake -Dqmlui=ON
ninja qmlui/qlcplus5.exe engine/src/qlcplusengine.dll
```

Notes: `platforms/windows` insists on `libusb-1.0.dll` in `C:\msys64\mingw64\bin` even though nothing links it (mingw64 no longer ships
libusb; the ucrt64 package's DLL satisfies the check). The `dmxusb` plugin needs FTDI's D2XX SDK at `C:/projects/D2XXSDK` and the
`udmx` plugin needs libusb headers, so skip those targets if you don't need USB-DMX hardware.

## Floor control for XY pads (`floor-control.patch`)

QLC+ 5's XY pad has a "Floor control" option (`VCXYPad::floorControl`): the pad becomes the stage floor seen from above and a side fader sets the
height of the point the fixtures aim at. The stock web access does not expose it, so a browser UI could only show a plain Pan/Tilt pad.
`floor-control.patch` (39 added lines in `webaccess/src/webaccess-qml.{cpp,h}`, applied after `info-api.patch`) adds:

* `/vc.json`, XY pad widgets: `floorControl`, `floorPosition` / `floorSize` (`{x,y,z}` in metres; the size is the 3D-view environment size), `floorHeightMax`, `floorHeightStep`.
* Websocket in: `<id>|XYPAD_FLOOR|<x>|<y>|<z>` sets the target (metres), clamped by QLC+ to the pad's range window and 0 .. `floorHeightMax`; ignored when the pad is not in floor mode.
* Websocket out: `<id>|XYPAD_FLOOR|<on>|<x>|<y>|<z>|<sizeX>|<sizeZ>` whenever the target or the mode changes.

```bash
git apply --whitespace=nowarn qlcplus-patch/info-api.patch
git apply --whitespace=nowarn qlcplus-patch/floor-control.patch
```

Tested (QLC+ 5, Qt 6.10.2 MinGW, built with the project's `-Werror`): a workspace with one floor pad and one normal pad returned the new fields for both;
a set of `2.5 / 4 / 1.5` was echoed back; `99 / 99 / 99` was clamped to `11 / 20 / 6` (stage 11 x 6 m, 20 m maximum height); the same command to the normal pad changed nothing.
The modern UI then showed the pad in floor mode, followed server-side changes live and sent the target on click, drag and height-fader moves.

## Everything in one patch (`all-changes.patch`)

`all-changes.patch` is the complete diff of the patched QLC+ source against `28cf5cac8` (info API, floor control web access, output mute / solo, the
pro-console theme of the native UI, 35 files). Use it instead of the separate patches above:

```bash
git apply --whitespace=nowarn qlcplus-patch/all-changes.patch
```

### Output mute / solo (native app and web)

Every Virtual Console widget has two runtime-only switches (never saved in the project): **M** mutes it, **S** solos it. A widget that is muted, inside a muted
frame, or cut by another widget's solo is *silenced*: it writes no DMX, starts no functions and ignores input. See `DESIGN.md` for the exact rule.

* Native: M / S buttons appear when the pointer is over a widget (always on for the ones that are active; the eye button in the toolbar pins them for touch
  screens), frames carry them in their header. A hatched red overlay marks a muted widget. The speaker button in the toolbar mutes everything, and clears all
  mute and solo flags when anything is active.
* What a mute cuts per widget type: level sliders (the channels they hold are released, the level is written again on unmute), buttons (the function they
  started is stopped, no start while muted), cue lists (the chaser is stopped), XY pads and audio triggers (no more writes). Speed dials, clocks and RGB matrix
  controls only ignore input while muted. An XY pad cannot return pan / tilt to zero, those channels hold their last position.
* Web access: `<id>|WIDGET_MUTE|0/1`, `<id>|WIDGET_SOLO|0/1`, `VC_MUTE_ALL|0/1`; QLC+ answers `<id>|WIDGET_STATE|<muted>|<solo>|<silenced>` and `/vc.json` widgets
  carry `muted`, `solo`, `silenced`. The `...DISABLE` notifications keep reporting a widget's own enable state, so a muted frame does not look disabled.
* Verified on a build of this patch: with all widgets muted, `/vc.json` reports 18 of 18 silenced; a level slider set to 200 wrote 200 to its channel, muting it
  dropped the channel to 0, unmuting wrote 200 again; soloing one slider silenced the other 17 widgets and left the slider live.

### Zero on mute and the default web server

* **Zero on mute:** an option (toolbar button with a down arrow in the Virtual Console; web: `Zero on mute` next to Mute all; websocket `VC_ZERO_ON_MUTE|0/1`, `/vc.json` `zeroOnMute`, kept in the application settings). When on, a muted widget writes 0 once to the channels it holds: level slider channels, XY pad pan and tilt, audio trigger DMX bars. Off by default, a mute only stops the widget (pan / tilt then hold their last position). Verified on a level slider driving a non-dimmer channel: held at 200 with the option off, 0 with it on, 200 again after unmuting. The XY pad and audio trigger paths use the same code but were not observed.
* **Web server on by default:** QLC+ now starts the web server without `-w` (port 9999 unless `--web-port` is given). `--no-web` turns it off. Checked: a launch with no web flags served `/vc.json` on 9999, a launch with `--no-web` served nothing. Note it is open to the network unless `--web-auth` is used.

### Floor control aiming (`qmlui/virtualconsole/floormath.h`)

The floor target is turned into Pan / Tilt by the Position3D palette (`engine/src/qlcpalette.cpp`), which returns one pair per head: Pan inside the first turn, Tilt on one side of its middle. `VCXYPad::writeDMXFloor` now picks, for heads that pan more than 360° (the MOVILED BEAM 150: 540° / 270°), among every pair that points at the same spot: whole turns more of Pan, and Pan half a turn away with Tilt mirrored (the head tipped over the vertical). It takes the one inside both travels that needs the least movement from where the head last was, and stays clear of the end stops. Effect: both halves of the Tilt range are used, a target crossing the point right below a head makes it tip through the vertical instead of spinning Pan by 180°, and Pan stays further from the cable-twisting ends. A tipped head projects a gobo upside down, round beams do not care. Heads with 360° or less of Pan keep the palette values untouched.

The choice is a pure function, `chooseFloorAim()`; `qlcplus-patch/floormath-test.cpp` (build with `g++ -std=c++17 -I qmlui/virtualconsole`) checks 100000 random cases: the result always points the same way, stays inside both travels, never moves farther than the old scheme (end-stop allowance aside), and is shorter in about half of the cases.

### Floor control: trim, tipping, keep-out zones, head speed

All four are per XY pad, only meaningful in floor mode, neutral by default, and stored in the pad's own project XML (older shows load unchanged).

* **Aim trim** (per fixture or head entry): a fixed Pan / Tilt correction in degrees of travel, added after the aiming math and clamped to the travel. Edit it with the crosshair button in the pad's Fixtures toolbar. "Aim all at the middle of the stage" (Calibrate) puts the target there, ignoring the zones, so each beam can be trimmed onto a marker. XML: `<Fixture ...><Trim Pan="12" Tilt="-5"/></Fixture>`.
* **Allow tipping over the vertical** (default on): off keeps only the whole-turn solutions, for gobo shows. XML: attribute `FloorAllowTip="0"` on `<XYPad>`.
* **Keep-out zones**: rectangles in metres (X from-to, Z from-to); a target inside one is moved to the nearest free point just outside, and nothing happens when the zones cover the whole stage. Hatched on the pad (native and web). XML: `<FloorZones><Zone X0="3" Z0="1" X1="5" Z1="3"/></FloorZones>`.
* **Max head speed** (degrees per second, 0 = unlimited): Pan and Tilt fade over (largest angle to travel) / speed instead of jumping. XML: attribute `FloorMaxSpeed="90"`.
* **Straight-line walking of the target** (always on): the heads are not aimed straight at the wanted point; the aiming point walks to it along the straight floor line, in steps small enough that no Pan / Tilt axis has to move more than the head speed above (100 degrees per second per axis when none is set, `kFloorWalkSpeed` in `vcxypad.cpp`; it speeds up and slows down at 400 degrees per second squared, `kFloorWalkAccel`, so the heads are not started and stopped at full speed, and each step is corrected until it really moves the farthest axis by the allowed amount). A target that jumps (a fast drag, a click far away) used to make each axis run on its own timing, so the beam curved to the new spot, and close to the point below a head it swung around the head. The aim at every point is still exact; the beam only slows down where a head has to turn a lot (pan-limited), for example when passing the point right below it. `floorStepFraction()` in `floormath.h` is tested in `floormath-test.cpp`; the walking itself is in `VCXYPad::writeDMXFloor()` and `computeFloorAim()`. If a head is slower than the default, lower Max head speed to what it can do.
* **Keep-out zone entry:** each zone is a header (Zone N, remove) over a two column grid with a label on every field (X from, X to, Z from, Z to), so the numbers are fully visible; the rows are no longer rebuilt while a value is typed; metres are typed with a dot or a comma; moving one edge past the other carries the other edge along (the zone keeps its size) instead of swapping the two numbers.
* **Web:** `/vc.json` XY pad widgets also carry `floorAllowTip`, `floorMaxSpeed` and `floorZones` (`[{x0,z0,x1,z1}]`); the web pad draws the zones, the server enforces them.

Checked: standalone tests of the tip option and the zone clamp (`floormath-test.cpp`); on a pad loaded from XML with tipping off, a 12 / -5 trim, 90 deg/s and one zone, the pad reported the options in `/vc.json`, moved a target inside the zone to just outside it (3.0 m edge) and left a free target alone, and a debug log showed no tipping, the trim read from the file and fade times of 1755 ms for 158 deg and 189 ms for 17 deg at 90 deg/s. Not checked on screen: the new panels and the zone overlay (screen captures of the test instance were unreliable), only linted and loaded without QML warnings; not checked on real heads.

### DMX input priority (console on a USB-DMX input)

Each universe in passthrough mode has a priority: *Highest value wins* (the old behaviour); *Console on top* (the input replaces QLC+ on the console channels, zero included); *Console on top, zero releases* (an input above 0 wins and QLC+ cannot touch that channel, an input of 0 releases it and QLC+ keeps its value). The console channels are a list, not one range: `1,5-12,512` where `,` separates and `-` means through (all 512 by default, spaces and reversed ranges are accepted, anything that is not a channel list is ignored); *Console underneath* (a channel QLC+ sets above 0 cannot be touched by the console, the console changes only the channels QLC+ leaves at 0). Mode numbers: 0 highest, 1 on top, 2 underneath, 3 on top with release (`PassthroughMode="console-on-top-release"` in the project). Channels parked in Simple Desk (and sliders that took over a channel) are above the input in every mode. Set it in the app (the sliders button next to the passthrough arrow of a universe in Input/Output) or on the web Settings page; stored in the project as `PassthroughMode` (`console-on-top` / `console-on-top-release` / `console-below`), `PassthroughChannels` (for example `1,5-12,512`; the first build wrote `PassthroughFirst`/`PassthroughLast`, still read) on the <Universe>; websocket `QLC+IO|PASSTHROUGHMODE|<universe>|0..3`, `QLC+IO|PASSTHROUGHCHANNELS|<universe>|1,5-12,512`. The merge rules are the pure function in `engine/src/passthroughmath.h`, tested by `qlcplus-patch/passthrough-test.cpp` (`g++ -std=c++17 -I engine/src`). It lives in the engine DLL: `qlcplusengine.dll` has to be replaced together with the exe. Not tried with a real console: the USB-DMX plugin reads DMX input on the Enttec DMX USB Pro / Pro Mk2 and the DMXKing Ultra Pro, the Open-style Enttec adapters are output only.

### Native theme

`qmlui/qml/UISettings.qml` carries the "pro console" palette of `DESIGN.md`; `UiManager` ignores a saved palette from before theme version 2, so an old
`qlcplusUiStyle.json` cannot override it (scaling and other sizes are kept). Flat top tabs with glyphs, flat buttons, faders, combo / spin / check boxes, VC
buttons and frame headers. The raster icons of the side panels and tool windows are not redone yet.

### What changed, in every "unsaved changes" question

The questions that ask whether to save first (new project, open a project or a recent one, drop a file, quit; closing a fixture definition in the fixture editor; leaving the input profile editor) now list what would be lost, under the message, in a scrolling list: `Added Fixture "Cob 1"`, `Removed Function "Chase" (Chaser)`, `Changed XY pad "Floor pad": Floor position, Floor zones` (added green, removed red). `CustomPopupDialog` got two properties for it, `details` (list of lines) and `detailsTitle`; the three dialogs fill `details` in `onAboutToShow` from `App::unsavedChanges()`, `EditorView::unsavedChanges()` and `InputProfileEditor::unsavedChanges()`.

How it is worked out (`qmlui/projectdiff.cpp`, QtCore only, tested by `qlcplus-patch/projectdiff-test.cpp`): the project is kept as XML when it is loaded, created or saved (`App::m_savedXml`, taken whenever the project becomes "not modified"), and the XML as it would be saved now is compared with it. Elements are paired by their identity (ID, Number, Name, Caption), not by position, so reordering is not a change; the Creator stamp and the page that happens to be open are ignored. The engine and the Virtual Console are compared item by item (fixtures, functions, groups, palettes, universes, widgets and frames), anything else as one settings line with the names of what differs. A project that was never saved is compared with an empty one. At most 40 lines are shown, then "... and N more changes". When the project is marked as changed but nothing can be listed, the dialog says so. Note: the baseline is connected to `App::docModifiedChanged`, not to `Doc::modified`: a pointer to an engine signal does not match across the engine DLL on Windows and the connection silently does nothing.

### Show editor (`engine/src/showrunner.cpp`, `qmlui/showmanager.cpp`, `qml/showmanager/ShowManager.qml`)

* **The cursor line did not move** when a Show with a BPM time division (BPM 4/4, 3/4, 2/4) had only time-based items on its tracks, an Audio file for example: `ShowRunner::write` reported the position only once a beat was synced, and that needs beat-based Functions. It now reports the plain elapsed milliseconds when there are none (the UI scales them to beats at the current BPM). Checked with a test project holding a Show in Time and one in BPM 4/4 with a time-based item: both reported their position on every tick in the log (the BPM one reported nothing before).
* Clicking the ruler or the tracks while the Show plays now plays from there (stop and start again at that time), instead of only moving the line. Clicking on the tracks in a BPM timeline used the time scale instead of the beat scale; both clicks now use the same conversion.
* Stop/rewind (and Home) scroll the timeline back to the cursor when it is out of view.
* The clock shows the elapsed time and the length of the Show (`00:00:12.3 / 00:00:40.0`); its box follows the width of the text.
* Keyboard: Space plays/pauses, Home goes back to the start, Delete removes the selected items (after the same question as the button), Ctrl+C / Ctrl+V copy and paste. They do nothing while a text field has the focus. The copy/cut/paste shortcuts of the Show Manager and of the Virtual Console are bound with `sequences:` so every key combination of the platform works.

### Widget panels, checked in the code

The Audio Trigger panel showed only Appearance and Position and size: two labels that already set a `labelColor` had got a second one from the restyle ("Duplicate binding"), which stops a QML file from loading, so the "Spectrum Bars" section never appeared. Fixed. All 259 QML files of `qmlui/qml` were then linted for duplicate bindings and syntax errors (none left), every widget panel resource was matched with the qrc, and the properties and invokables of each widget class (button, slider, XY pad, cue list, speed dial, clock, audio triggers, animation, frame, base widget) were compared with what its QML panels mention: nothing the code offers as a setting lacks a control (the few names left are used by the side panels or never were controls in stock QLC+). The shared widget panel kept every stock control; "Basic properties" is now "Appearance", with a new "Position and size" section.

### The modern interface, served by the application (`webaccess/src/webaccessbase.cpp`, `webaccess-qml.cpp`)

The web server on port 9999 (the same one that carries the websocket) now also serves the files of the modern interface (qlcplus-modern-ui), so the Node server is not needed.
`WebAccessBase::handleModernUiRequest` answers, before anything else of the QML web server:

* `/`, the other pages and `/assets/...`: the files of the folder named by the `QLCPLUS_MODERN_UI` environment variable, or else `Web/modern-ui` next to the application (looked at on every request, so
  edited files show on reload). A fixed list of file types is served, a path that climbs out of the folder (`..`, also encoded) gets the 404 page, and without an `index.html` there nothing is served and the
  classic page stays at `/`.
* `/__status` (`{"upstream":"this QLC+ application","reachable":true}`) and `/__fixtures` (the patch of the open project as JSON, in the shape `server.js` used to give; a POST is refused with 405 because the patch is the
  one of the open project): the two calls the interface used to ask `server.js`.

`/classic` (and `/classic/<file>`) always gives the classic page and its files, bypassing the modern ones (the classic page and the modern interface both have a `keypad.html`). `/config`, `/simpleDesk`,
`/vc.json`, `/loadProject`, `/qrc/...` and the websocket are unchanged, and still behind the web access passwords when those are on.

Checked on a test instance (port 9500) with the stock web files in `Web/` and the interface in `Web/modern-ui/`: every page and every file the pages reference is served with the right content type (14 files, none missing),
`/classic`, `/config`, `/simpleDesk`, `/vc.json` answer as before, `/__fixtures` lists the 12 fixtures of the project, `HEAD` works, five path traversal attempts all give the 404 page, and the websocket calls
(`getFixturesNumber`, `getFixturesList`) work on the same port. The packaged application (see `installer/` in the modern interface project) was installed silently into a test folder and run from there with an empty user
profile, which also showed that the custom fixture definitions come from the package.

### 3D view: a colour macro is a colour, not a filter (`qmlui/mainview3d.cpp`, `updateFixtureItem`)

On a fixture with its own R/G/B emitters, a colour channel slot that is a `ColorMacro` with a colour (like the COB SPOT 80 channel 8, 1-17 red ... 126-127 ice blue) now *replaces* the head colour in the 3D view, as on the real light (the macro overrides the R/G/B/W values), instead of being multiplied with it. Before, R/G/B/W at 0 times any macro colour stayed black, and red 255 with the green macro came out black. The master dimmer still sets the brightness. A fixture without R/G/B emitters (a colour wheel) keeps the filter; macro values with no single colour (the jump, gradual and sound programs of the COB) leave the R/G/B/W colour as it was.
Checked off-screen in the 3D view with the COB channels set over the websocket (green, blue, pink macros lit, red with no macro lit, a program value shows no colour); each fixture was not looked at on its own.

### Blackout state follows the engine (`qmlui/inputoutputmanager.cpp`, `qmlui/virtualconsole/vcbutton.cpp`)

The Blackout chip of the top bar and the Blackout buttons of the Virtual Console kept their own copy of the state, set only when they were pressed themselves, so a blackout switched from the web interface (or a script, or another button)
reached the engine and the web clients but not them. `InputOutputManager` now follows `InputOutputMap::blackoutChanged` (its `setBlackout` only asks the engine), and a VC button with the Blackout action sets its state from the same signal
(and from the current state when its action is set); pressing it asks for the opposite of what it shows. Checked off-screen: the web interface turned blackout on and off and both the chip and two VC Blackout buttons followed (red chip and
green buttons, then back).

### Simple Desk keypad: the extended commands of the web keypad (`engine/src/keypadparser.cpp`, `qmlui/simpledesk.cpp`, `qml/KeyPad.qml`, `qml/SimpleDesk.qml`)

`KeyPadParser::evaluate` is a wrapper (fixtures of the project in, writes out) around `engine/src/keypadmath.h`, a Qt free port of the grammar of the modern web keypad (`public/assets/js/keypad-parser.js` of qlcplus-modern-ui), on top of the old commands (`AT`, `THRU`, `BY`, `FULL`, `ZERO`, `+`, `-`, `+%`, `-%`): `%` is percent of 255 (`5 AT % 50`, also `AT 50 %`),
`OF` names channels of fixtures (`1 THRU 3 OF 2 AT FULL`, `1 OF 1 THRU 8 AT % 50`; fixture numbers follow the order the fixtures were added in, each in its own universe, over a universe border too), `AND` picks (`1 THRU 4 AND 9 AND 12 THRU 14`)
and `AND` after `AT` lists values (`1 AND 2 AND 3 AT 50 AND 70`: the last value repeats). The old `parseCommand` is still there. The Simple Desk uses `evaluate`: channels of the universe on show are set as before, channels of fixtures in another
universe through `setAbsoluteChannelValue`. A command that is not understood stays in the box and the reason is shown in red next to "Commands history" (`simpleDesk.keypadFeedback`), a good one shows "N channel(s) set" with notes (a fixture that does not exist, channels it does not have).
The keys are laid out like the web keypad (`7 8 9 AT` / `4 5 6 THRU` / `1 2 3 FULL` / `-% 0 +% ZERO` / `% OF BY AND` / `ENTER` over three columns and `CLR`), which makes a seventh row (the rows are a little lower to keep the height); the keypad without the DMX keys (beat tap) is unchanged. The buttons write `+%` and `-%`; typed as two words, `+ %` means `+%` too (as in the old native parser).
The parser is in the engine library, so `qlcplusengine.dll` has to be replaced together with the exe.

**Safe to type into.** `keypadmath.h` refuses a command that is incomplete or unclear, as a whole, and writes nothing: `5` or `1 THRU 8` with no `AT`/`FULL`/`ZERO` (the old parser kept the value, the first web version wrote 0), `5 AT`, a trailing
`THRU`/`BY`/`OF`/`AND`/`+`/`%`, two numbers in a row, channel/fixture 0, `BY 0`, `OF` after `AT` or twice, a `%` without a value, unknown words (`5.5`, `-5`, `0x10`); a backwards range is read the right way round, duplicates are written once,
values and percentages are limited with a note, channels above 512 are skipped with a note, and the limits are 500 characters, 9 digit numbers and 8192 writes. A command with no channels typed works on the channels of the last one, also for
`+%`/`-%` (it used to apply the plain number). The word list, the rules and the messages are the same as the web keypad's, and the two are held together by tests:
`qlcplus-patch/keypad-cases.txt` (140 cases, run by `keypad-test.cpp` here: `g++ -std=c++17 -I engine/src qlcplus-patch/keypad-test.cpp -o keypad-test && ./keypad-test qlcplus-patch/keypad-cases.txt`, and by `dev/test-keypad.mjs` of the web interface)
and a differential fuzz test (`keypad-fuzz.cpp` + `dev/fuzz-keypad.mjs`: 30000 random and broken commands, each answered with and without remembered channels, 60010 answers, identical on both sides; the accepted ones are checked for values 0-255, channels
in range, at most 8192 writes). Differences to the old `parseCommand`, which is still there for the classic widgets: `+ %` typed as two words means `+%`.
Checked off-screen by typing into the Simple Desk keypad of a 12 fixture project and reading the DMX back: `1 THRU 3 AT % 50` (128 on 1-3), `1 OF 2 AT FULL` (255 on channel 9), `1 AND 3 OF 3 AT 50 AND 70` (50 on 17, 70 on 19), `3 OF 4 AT % 50 AND 75` (128 on 27),
`1 OF 99 AT 5` (red message, nothing set). Not tried: a fixture in another universe than the one on show, relative commands (`+%`, `-%`) on the desk.

### Chaser: editing a step's fade in / fade out (`qmlui/chasereditor.cpp`)

With Fade In or Fade Out of a chaser on "Default" (every step uses the time of its own function), editing a step's fade did nothing: the editor opened, and the value stayed where it was, because a step has no fade time of
its own in that mode and `setStepSpeed` only handled "Common" and "Per Step". Editing a step's fade in or out in "Default" mode now switches that mode to "Per Step", first giving every step the fade time it uses now
(undo steps are recorded), so nothing else changes. Compiled; not tried in the application (the popup could not be driven from the off-screen test runner).

### 3D preview: lighter on the GPU (`qmlui/main.cpp`, `qmlui/qml/fixturesfunctions/3DView/`)

Measured on a laptop with an RTX 4050 and the Intel UHD 770 of the CPU: the 3D view ran on the **Intel** chip, the one Windows starts every program on, and with the stage lit it kept that GPU at about 100 % (30 frames per second at best, and the desktop, which the same chip draws, lagged with it).
It now runs on the RTX 4050 at 60 frames per second with that GPU about 35 % busy, and the picture is the same.

* **GPU choice.** `main.cpp` exports `NvOptimusEnablement` and `AmdPowerXpressRequestHighPerformance` (Windows), which the NVIDIA and AMD drivers read to start the program on the discrete GPU. On a computer without a discrete GPU nothing reads them and the
  integrated one is used. On Linux (Mesa) it sets `DRI_PRIME=1` only when `QLCPLUS_PRIME_GPU` is set in the environment (opt-in: on by default it was suspected of leaving the window blank; the Linux part is not tried). A GPU picked for the program in the Windows graphics settings still wins over the exports.
* **Dark fixtures cost nothing.** The shadow, shading, front depth and scattering passes of a head are switched off in the frame graph (`enabled`) while its light is off. Before, each head cleared a 1024x1024 RGBA32F texture and rebound framebuffers
  every frame, lit or not.
* **Half the memory traffic.** The G-buffer, the light target, the bloom chain and the two post targets are RGBA16F instead of RGBA32F (the front depth keeps RGBA32F, it holds positions).
* **Beam shader.** `spotlight_scattering.frag` takes fewer samples on a ray shorter than the cone (same spacing), no longer computes a phase function that was never used in the sum, and the gobo math is out of the loop. Both spotlight shaders return at once for a zero intensity.
* Medium quality uses 512x512 shadow maps (High and Ultra 1024x1024).
* `QLCPLUS_3D_STATS=1` in the environment turns the FPS counter on at start and, with `-d`, logs the frames per second once a second.

Checked off-screen with the full stage and the practice show (the GPU load of the process read with the Windows GPU counters, screenshots of the old and the new build next to each other). Not checked on a computer without a discrete GPU, on Linux, or on a real show with sound.

## Blackout and stop all (`safety-api.patch`)

Two small calls shared by the classic and the QML web server (49 added lines, `webaccess/src/webaccessbase.{h,cpp}` plus a one-line hook in each of `webaccess-qml.cpp` and `webaccess.cpp`),
used by the web UI's Blackout / Stop all strip and command palette. It is also part of `all-changes.patch`.

| Call | Reply payload |
| --- | --- |
| `getBlackout` | `0` or `1` |
| `setBlackout\|0\|1` | the new state; every connected client also receives `QLC+API\|getBlackout\|<state>` (the signal is connected to `InputOutputMap::blackoutChanged`, so a VC Blackout button or the native app changes it for everyone) |
| `stopAllFunctions` | `ok`; stops every running function immediately (`MasterTimer::stopAllFunctions`) |

Tested on a build of this patch (QLC+ 5, Qt 6.10.2 MinGW, `-Werror`): `getBlackout` answered `0`, `setBlackout|1` answered `1` and was broadcast, `getBlackout` then answered `1`, `setBlackout|0` restored it;
with one function running, `stopAllFunctions` answered `ok` and the function's status went from `Running` to `Stopped`. A stock QLC+ answers these calls with an empty payload, which is how the UI detects it.

### Project safety (`qmlui/backupmanager.*`, `qml/popup/PopupRestoreBackup.qml`, `BackupPopups.qml`, `App::saveXML`)

* **Safe write:** a save goes to `<project>.temp`, which is read back and must be a well-formed workspace (root `Workspace`, an `Engine` element) before it replaces the project file in one `MoveFileEx` (Windows) or rename step. A write that fails, or a file that does not verify, leaves the previous project untouched and shows "The project was not saved" with the reason; when only the final replace fails, the new version stays as `<project>.temp`.
* **Rolling backups:** the version that a save is about to replace, and the file as it was when it was opened (`...-opened.qxw`), are copied to `<project folder>/backups/<project name>/<yyyyMMdd-HHmmss>.qxw`; identical content is not copied twice. The newest 30 are kept, older ones only one per day for 14 days; files that do not have a backup name are never touched.
* **Restore:** Actions menu, "Restore a previous version..." lists the backups (date, age, fixtures, functions, size, "when opened" tag); restoring asks once, loads the version as the open project and does not touch the file on disk until you save. "Open backups folder" opens it in the file manager.
* **Autosave recovery:** opening a project whose `<project>.autosave.qxw` is newer than the file offers Recover / Ignore.
* Verified: `backup_test.cpp`-style checks of the real `BackupManager` (truncated, empty, wrong-root and engine-less files fail verification; a failed replace leaves the destination alone; de-duplication, same-second names, pruning; the list), and in the app on a copy of the stage workspace: the recovery dialog, Recover, a save (project replaced, previous version kept as the opened backup, no stray files), the restore dialog and a restore of the older version (open project changed, file on disk unchanged), and a save onto a read-only project (error dialog, project untouched, new version kept as `.temp`).

## Calls

Sent as websocket text frames `QLC+API|<call>|<args>`; the reply is `QLC+API|<call>|<payload>`. Universe numbers and DMX
addresses are **1-based** everywhere, like `getChannelsValues`. Text fields have `|` replaced by `/`. Unknown ids give an empty payload.

| Call | Reply payload |
| --- | --- |
| `getFixturesNumber` | `count` |
| `getFixturesList` | `id\|name\|universe\|address\|channels` repeated per fixture, flattened |
| `getFixtureInfo\|<id>` | `id\|name\|manufacturer\|model\|mode\|type\|universe\|address\|channels` |
| `getFixtureChannels\|<id>` | `index\|name\|group\|colour` repeated per channel (`index` 1-based within the fixture; `colour` like `#FF0000` or empty) |
| `getFixtureForAddress\|<universe>\|<address>` | `fixtureId\|channelIndex`, or `-1\|0` when nothing is patched there |
| `getUniversesNumber` | `count` |
| `getUniversesList` | `index\|name` repeated per universe |
| `getFixtureGroupsList` | `id\|name\|fixtureId,fixtureId,…` repeated per group |

Detecting support from a client: `getFixturesNumber` returns a number on a patched server and an empty payload on a stock one
(stock QLC+ answers every unknown call with `QLC+API|<call>|`).

Example, 2 fixtures:

```
> QLC+API|getFixturesList
< QLC+API|getFixturesList|0|COB SPOT [1]|1|1|8|1|COB SPOT [2]|1|9|8
```
