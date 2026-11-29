# Stage workspace

Generated from the auditorium photo and the fixture list you gave (`x` = MARK COB SPOT 80, `y` = MARK **MOVILED BEAM 150**).
Truss, left to right: `COB COB BEAM COB COB BEAM [projector] BEAM COB COB BEAM COB COB` — 8 COBs + 4 beams, projector not patched.

| File | What it is |
| --- | --- |
| `stage.qxw` | Workspace: 12 fixtures, 5 groups, 3D/2D layout, 6 scenes, a Virtual Console page |
| `MARK-MOVILED-BEAM-150.qxf` | Fixture definition for the beams, from the manufacturer's manual (not in the QLC+ library) |
| `MARK-COB-SPOT.qxf` | Your COB SPOT 80 definition (model name `COB SPOT 80`, author `generated from stage photo`, like the MOVILED file): your original channels with `FLASH` replaced by the `STROBE` preset (`ShutterStrobeSlowFast`), plus the physical data from the manual (100 W, 60° beam, 210×240×260 mm, 3.5 kg, 3-pin). Channels 6–8 follow the school test results (`cob-tests/RESULTS.md`): strobe ranges, SPEED, colour-program ranges and the CH8 colour list (red, green, blue, white, yellow, cyan, pink, very light ice blue). Not generated. |
| `generate.js` | Rebuilds the beam definition and the workspace — edit `CONFIG` at the top, run `node generate.js` |
| `cob-tests/` | Channel tests for the COB SPOT 80's uncertain channels (CH6–CH8): `COB-CHANNEL-TESTS.md` is a printable sheet written for the Net.DO MAX512 console (fader positions, no PC); `cob-tests.qxw` is the same 55 states as QLC+ scenes; `generate-tests.js` rebuilds both |
| `backup/` | Earlier versions: your original COB definition, previous workspaces, the old wrongly-named beam definition |

## Install

1. Copy `MARK-MOVILED-BEAM-150.qxf` into your user fixtures folder, `C:\Users\<you>\QLC+\Fixtures` (next to `MARK-COB-SPOT.qxf`), and restart QLC+.
2. Open `stage.qxw`. Assign an output to **Universe 1** (ArtNet / E1.31 / USB) in Inputs/Outputs — the file deliberately has none.

## Patch (universe 1) — please check against the hardware

Fixture numbers (the keypad's `OF` numbers) are the order in QLC+: the 8 COBs first, then the 4 beams.
So `OF 1 THRU 8` = all COBs, `OF 9 THRU 12` = all beams. The 3D view and the "Stage left / Stage right" groups follow the
physical order on the truss.

| # | Fixture | Truss position (left → right, projector skipped) | Address | Ch |
| --- | --- | --- | --- | --- |
| 1 | COB SPOT 80 [1] | 1st | 1–8 | 8 |
| 2 | COB SPOT 80 [2] | 2nd | 9–16 | 8 |
| 3 | COB SPOT 80 [3] | 4th | 17–24 | 8 |
| 4 | COB SPOT 80 [4] | 5th | 25–32 | 8 |
| 5 | COB SPOT 80 [5] | 8th | 33–40 | 8 |
| 6 | COB SPOT 80 [6] | 9th | 41–48 | 8 |
| 7 | COB SPOT 80 [7] | 11th | 49–56 | 8 |
| 8 | COB SPOT 80 [8] | 12th | 57–64 | 8 |
| 9 | MOVILED BEAM 150 [1] | 3rd | 65–80 | 16 |
| 10 | MOVILED BEAM 150 [2] | 6th | 81–96 | 16 |
| 11 | MOVILED BEAM 150 [3] | 7th | 97–112 | 16 |
| 12 | MOVILED BEAM 150 [4] | 10th | 113–128 | 16 |

**These addresses are an assumption.** The COBs keep the 1–64 block from your original workspace; the beams are stacked after
them. A photo can't show DMX addresses — set them to match the menus on the real units.

## MOVILED BEAM 150 definition

Built from the MARK MOVILED BEAM 150 manual (V1.2): 1 × 150 W white LED, 15° beam, pan 540° / tilt 270°, 285 × 490 × 230 mm, 7 kg,
250 W, 3-pin XLR. It has the manual's four DMX modes (**10 / 12 / 14 / 16 CHANNEL**, selected in the unit's menu); the workspace uses
**16 CHANNEL**, which is exactly your scheme:

`1 Pan · 2 Pan Fine · 3 Tilt · 4 Tilt Fine · 5 Pan/Tilt Speed · 6 Dimmer · 7 Strobe · 8 Color · 9 Gobo 1 · 10 Gobo 2 ·
11 Gobo 2 Rotation · 12 Focus · 13 Triple Split (3-face prism) · 14 Prism Rotation · 15 Program · 16 Reset`

The QLC+ presets you set in the fixture editor are mirrored in `generate.js`: Focus is `BeamFocusNearFar`; on the capabilities, strobe 8–250
is `StrobeSlowToFast`, the seven wheel colours are `ColorMacro` (with their colour), the 8 fixed gobos and the 6 rotating gobos are `GoboMacro`,
the 8 shake ranges are `GoboShakeMacro`, and reset 250–253 is `ResetAll`. (The generated file is checked to match yours channel by channel;
your copy additionally has a `<Head>` block and Depth 232 mm / 255 W, where the manual says 230 mm / 250 W — those were not mirrored.)

Every channel carries the manual's real value ranges (color wheel, 8 fixed gobos + shakes, 6 rotating gobos, gobo rotation, strobe,
prism, program, reset). Channels 5, 15 and 16 are real functions even though you don't use them: **16 Reset** (250–253) will reset
the head if anything writes that range, so don't put it in scenes. The scenes only drive the dimmer. Note the strobe channel is
*open* at 0–7 and 251–255 and strobes in between, so a closed shutter is not something DMX can do on this fixture.

## 3D layout

Positions and rotations are stored in `generate.js` (`CONFIG.placement`, mm and degrees, per fixture) and come out as `XPos`/`YPos`/`ZPos`
and `XRot`/`YRot`/`ZRot` in the workspace. The current values were read back from the `stage.qxw` you saved in QLC+: grid 11 × 4 × 6 m;
COBs at height 3759 mm, depth 6140 mm, X rotation 327° (COB 1) / 329° (COB 2–8); beams at height 3679 mm, depth 6140 mm, Y rotation 180°.
Edit the numbers and re-run `node generate.js` to move or re-aim.

## Re-running the generator on a file saved from QLC+

`node generate.js` never regenerates a `stage.qxw` that QLC+ has saved (it may hold edits you made in the app). It **merges in place**:

| | |
| --- | --- |
| Always synced from `CONFIG` | 3D layout of the 12 fixtures (positions and `XRot`/`YRot`/`ZRot`) |
| Added if missing | fixtures, groups, layout entries |
| Only with `--update-patch` | rewrite existing fixtures (name, model, mode, address) and same-named groups from `CONFIG` |
| Never touched | scenes, Virtual Console, universes / I/O, window state, everything else |

Flags: `--dry-run` (report only, write nothing), `--update-patch`, `--fresh` (write `stage.generated.qxw` instead of merging).
Before every merge that changes something, the previous file is kept as `backup/stage.before-merge-<timestamp>.qxw`.
Line endings are preserved, and a second run changes nothing. Your own address edits made in QLC+ survive a normal run — that is why
the patch is not rewritten unless you ask. A file that this script itself produced (Author "generated from stage photo") is simply regenerated.

## Groups, scenes, Virtual Console

* Groups: All · COB SPOTS · BEAMS · Stage left · Stage right
* Scenes (folder "Stage"): All off · COB white / warm / cool / red · Beams on
* Virtual Console page "Stage": COB master and Beam master sliders (level on the dimmer channels), a toggle button per scene, Blackout.

## Verified

Loaded into the patched QLC+ build and read back over the new API (see the end of this file for the latest run). Not verified:
anything on real hardware, and pan/tilt direction.

### Latest verification run

Opened a copy of `stage.qxw` (after the MOVILED rename and the layout from your 17:25 save) in the patched QLC+ with both definitions installed,
and read it back over the API: 12 fixtures, all resolved to a definition (COB SPOT 80 / 8 CHANNEL, MOVILED BEAM 150 / 16 CHANNEL / Moving Head)
at the addresses above; the beam's 16 channels came back as Pan, Pan Fine, Tilt, Tilt Fine, Pan/Tilt Speed, Dimmer, Strobe, Color, Gobo 1,
Gobo 2, Gobo 2 Rotation, Focus, Triple Split, Prism Rotation, Program, Reset; 5 groups, 6 scenes, and both Virtual Console pages loaded.
