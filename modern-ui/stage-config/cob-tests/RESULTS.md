# MARK COB SPOT 80 - school test results

Run on the Net.DO MAX512 against one COB spot in 8-channel mode (the sheet is `COB-CHANNEL-TESTS.md`). These are the user's notes, as reported, followed by what
went into `MARK-COB-SPOT.qxf`.

## Reported

| Test | Result |
| --- | --- |
| Mode | 8 channel mode confirmed |
| Console display | reported as "0-255 no" (see open points) |
| CH6 | strobe: 0 open, 1-6 closed, 7-255 slow to fast |
| CH1 master | gates the colours and the programs |
| CH6 on programs | the strobe works on programs |
| A0, A1 | dark (master alone gives nothing) |
| A2 / A3 / A4 | red / green / blue |
| A5 | white, but a "weird" white (the white LED's tint differs from the RGB mix) |
| A6 | white (R+G+B) |
| A7, A8, A9 | white dimmer: steps up to full |
| A10 | dark (master at 0 with red on) |
| B0 | steady |
| B1-B255 | slow to fast strobe |
| CH8 0-127 | colour selection: 1-17 red, 18-35 green, 36-53 blue, 54-71 white, 72-89 yellow, 90-107 cyan, 108-125 pink, 126-127 very light ice blue (list read from the console later, see below) |
| CH8 128-169 | jump colour change, red to blue |
| CH8 179-210 | jump colour change, all colours |
| CH8 211-238 | gradual colour change, all colours |
| CH8 238-255 | sound colour change |
| CH7 | changes the speed of the colour changes, not of the sound change |
| CH8 programs | override the manual R/G/B/W values |

## In the fixture definition

CH6 `STROBE` (Shutter): 0 `Open`, 1-6 `Closed` (confirmed dark), 7-255 `Strobe slow to fast`. CH7 `SPEED` (was "UNKNOWN"): 0-255 `Color change speed, slow to fast`, not the sound mode.
CH8 `MACRO` (Colour): 0 `No color program (the R/G/B/W channels are in control)`, 1-17 `Red`, 18-35 `Green`, 36-53 `Blue`, 54-71 `White`, 72-89 `Yellow`, 90-107 `Cyan`, 108-125 `Pink`, 126-127 `Very light ice blue` (each with its colour as a `ColorMacro` capability), 128-169 `Jump color change, red to blue`, 170-210 `Jump color change, all colors`,
211-238 `Gradual color change, all colors`, 239-255 `Sound color change`. Channels 1-5 are unchanged. Both copies (`stage-config/` and `C:\Users\ProtonMe\QLC+\Fixtures\`) are identical;
earlier versions are in `backup/` (`...before-test-results-<time>`, `...before-test-answers-<time>`). Physical data is still the manual's.

## Answers to the open points

- CH6 1-6 is dark (closed), as in the summary line; the B table's "b1-255" was loose.
- CH8 170-178 belongs to the full jump change (reported range 179-210 was a slip): the range is 170-210.
- CH8 238 is gradual: gradual is 211-238, sound starts at 239.
- CH7 runs slow to fast.
- The console shows 0-255. The "no" was the answer to "did any fader stay locked after disabling X/Y".

## Still open

1. ~~CH8 0-127: the list of colours~~ answered (2026-11-11, values given by the user): 1-17 red, 18-35 green, 36-53 blue, 54-71 white, 72-89 yellow, 90-107 cyan, 108-125 pink, 126-127 very light ice blue. Value 0 is not in that list; it is labelled "no color program" because the manual R/G/B/W values work at 0 (CH8 programs override them). The swatch colours in the definition (pink `#ff66cc`, ice blue `#d6f0ff`, ...) are approximations, not measured.
2. ~~Master dimming programs (E3/E4)~~ answered: CH1 is a plain master dimmer for the whole light, whatever the source (R/G/B/W or a CH8 program), and 0 turns the light off. This is what the `Intensity` channel (master dimmer preset) already says, so the definition needed no change.
