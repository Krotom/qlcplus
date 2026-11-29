# MARK COB SPOT — channel tests on the Net.DO MAX512

Fixture under test: one COB spot, 8-channel mode. The other MARK COB models are 7-channel (COB SPOT 60) or 9-channel (COB SPOT 50.5, 100),
so with "not 7, not 9" the unit is almost certainly the **COB SPOT 80**. Channels 1–5 are certain; this sheet settles **CH6, CH7 and CH8**.
It is written for the MAX512 itself: no PC and no number entry are needed, you set each value by moving a fader until the console shows it.
(`cob-tests.qxw` in this folder is an optional QLC+ version of the same states.)

What the COB SPOT 80 manual claims (V2.3): CH6: 0 open, 1-255 strobe slow to fast.  CH7: 0-255 speed of the CH8 programs.  CH8: 0-50 none, 51-100 jump color change, 101-150 gradual change, 151-200 pulse change, 201-255 sound color change.
V2.2 differs slightly: Same, but CH6 0 = "no function" and CH8 51-100 = "program colour selection".

## Before you start

**On the fixture**
1. Menu → `d001` = 8-channel mode, DMX address 1 (`4001` would be the 4-channel mode and then everything below is shifted). Address you set: ______

**On the MAX512**
2. Power up and note the model/version on the LCD. By default the console is patched as 30 fixtures × 16 channels, so **fixture A1 = DMX address 1** — exactly the COB. (If someone changed the patch: PROGRAM → double-click FIXTURE (A) → number key 1 → turn the X wheel to the DMX-address item; it must read 001. Press PROGRAM to leave.)
3. **Select the fixture:** press **FIXTURE (A)**, then number key **1**. Its indicator lights = A1 is selected (a slowly flickering key means "remaining", not selected). Select only A1. The faders **CH1–CH8** now set the COB's channels 1–8 (the keys beside the fader group must be on **1–16**, not 17–32). Leave CH9–CH16 at 0.
4. **Disable X/Y for A1** (in A1's setting screen, PROGRAM → double-click FIXTURE (A) → key 1 → the X/Y items) so the wheels do not lock any fader. The manual does not describe the "off" setting, so check afterwards: move CH1–CH8 one by one, every fader must move the light or at least change its displayed value. Press PROGRAM to leave. Do not change the *number of channels* of a fixture: the manual warns that this shifts the DMX addresses of the others.
5. Only the COB under test should be connected or visible. **BLACKOUT** cuts all lights; **CLEAR** cancels the manual run without saving.

**Setting a value:** move the fader until the console displays the DMX value in the table. If you overshoot, move back slowly; the band edges below (50/51, 100/101, 150/151, 200/201) need the exact value, so check the display, not the fader position. If the console shows % instead of 0–255 for a channel, 1 % ≈ 2.55: 20 % ≈ 51, 40 % ≈ 102, 60 % ≈ 153, 80 % ≈ 204, and say so on the answer sheet.

**How to test a channel:** set the base state of the group once, then move **one** fader. Use both: (a) a **slow sweep** from 0 to 255, noting every value where something changes; (b) the **probe values** in the table — put the fader there and wait a few seconds (programs take time to show). Return to all-zero between groups, and whenever the light looks odd.

Write what you see in the last column. Short is fine: "steady", "flashing ~2 Hz", "fades red→green→blue, ~5 s per colour".

Do **not** use CH6–CH8 in real shows until these are answered — on sister models some of these channels start programs.

## A  Baseline: mode, channel order, master

Run these first. They confirm the unit is really in 8-channel mode at the address you patched, and that channels 1-5 are what we think.

| ID | Set (DMX value on the console display) | Manual / expected | Watch for | What you see |
| --- | --- | --- | --- | --- |
| **A0** | all channels 0 | dark |  | |
| **A1** | CH1 master → 255 | dark - no colour is on yet | does the master alone make light? | |
| **A2** | CH2 red → 255 | red |  | |
| **A3** | CH2 red → 0, CH3 green → 255 | green |  | |
| **A4** | CH3 green → 0, CH4 blue → 255 | blue |  | |
| **A5** | CH4 blue → 0, CH5 white → 255 | white (the separate white LED) | compare its tint with A6 | |
| **A6** | CH2 red → 255, CH3 green → 255, CH4 blue → 255, CH5 white → 0 | white-ish mix of R, G and B |  | |
| **A7** | CH1 master → 64, CH2 red → 0, CH3 green → 0, CH4 blue → 0, CH5 white → 255 | dimmer | brightness steps A7 / A8 / A9: linear or curved? | |
| **A8** | CH1 master → 128 | dimmer |  | |
| **A9** | CH1 master → 255 | full |  | |
| **A10** | CH1 master → 0, CH2 red → 255, CH5 white → 0 | unknown | does colour light with the master at 0? (does the master gate the colours?) | |

## B  CH6: strobe? (white on, everything else 0)

Is CH6 a strobe, and at which value does the flashing start? Sister models start at 1, 6, 11 or 16, so we test around all of them.

| ID | Set (DMX value on the console display) | Manual / expected | Watch for | What you see |
| --- | --- | --- | --- | --- |
| **B0** | all channels 0; CH1 master = 255, CH5 white = 255 | steady (open) | must be steady | |
| **B1** | CH6 → 1 | strobe, slow to fast | flashing yet? how fast? | |
| **B5** | CH6 → 5 | strobe, slow to fast | flashing yet? how fast? | |
| **B6** | CH6 → 6 | strobe, slow to fast | flashing yet? how fast? | |
| **B10** | CH6 → 10 | strobe, slow to fast | flashing yet? how fast? | |
| **B11** | CH6 → 11 | strobe, slow to fast | flashing yet? how fast? | |
| **B16** | CH6 → 16 | strobe, slow to fast | flashing yet? how fast? | |
| **B64** | CH6 → 64 | strobe, slow to fast | flashing yet? how fast? | |
| **B128** | CH6 → 128 | strobe, slow to fast | flashing yet? how fast? | |
| **B255** | CH6 → 255 | strobe, slow to fast | flashing yet? how fast? | |

Then slow-sweep CH6 from 0 upwards and write down the first DMX value at which the light flashes: ______ ; faster towards high values? ____

## C  CH8: macro bands (master 255, RGBW 0, CH7 = 128)

The most important group. Step through CH8 and write down what the light does. The edges (50/51, 100/101, 150/151, 200/201) tell us whether the manual's bands are right.

| ID | Set (DMX value on the console display) | Manual / expected | Watch for | What you see |
| --- | --- | --- | --- | --- |
| **C0** | all channels 0; CH1 master = 255, CH7 = 128 | no function (dark) | does it step, fade or hold one colour? | |
| **C25** | CH8 → 25 | no function (dark) | does it step, fade or hold one colour? | |
| **C50** | CH8 → 50 | no function (dark) | does it step, fade or hold one colour? | |
| **C51** | CH8 → 51 | program: jump / colour selection | does it step, fade or hold one colour? | |
| **C75** | CH8 → 75 | program: jump / colour selection | does it step, fade or hold one colour? | |
| **C100** | CH8 → 100 | program: jump / colour selection | does it step, fade or hold one colour? | |
| **C101** | CH8 → 101 | program: gradual change | does it step, fade or hold one colour? | |
| **C125** | CH8 → 125 | program: gradual change | does it step, fade or hold one colour? | |
| **C150** | CH8 → 150 | program: gradual change | does it step, fade or hold one colour? | |
| **C151** | CH8 → 151 | program: pulse change | does it step, fade or hold one colour? | |
| **C175** | CH8 → 175 | program: pulse change | does it step, fade or hold one colour? | |
| **C200** | CH8 → 200 | program: pulse change | does it step, fade or hold one colour? | |
| **C201** | CH8 → 201 | sound colour change | needs music or claps; what does it do in silence? | |
| **C230** | CH8 → 230 | sound colour change | needs music or claps; what does it do in silence? | |
| **C255** | CH8 → 255 | sound colour change | needs music or claps; what does it do in silence? | |

Then slow-sweep CH8 from 0 to 255 and write down the DMX value at every change of behaviour: ______________________

## D  CH7: speed? (master 255, RGBW 0)

The manual says CH7 only sets the speed of the CH8 programs. Check that it does, in which bands, and that it does nothing on its own.

| ID | Set (DMX value on the console display) | Manual / expected | Watch for | What you see |
| --- | --- | --- | --- | --- |
| **D1** | all channels 0; CH1 master = 255, CH8 = 125 | slowest or fastest? | note which end is fast | |
| **D2** | CH7 → 32 | faster/slower than D1 |  | |
| **D3** | CH7 → 128 |  |  | |
| **D4** | CH7 → 255 | the other extreme |  | |
| **D5** | CH7 → 0, CH8 → 175 | speed affects pulse? |  | |
| **D6** | CH7 → 255 |  |  | |
| **D7** | CH7 → 0, CH8 → 75 | speed affects it, or does it hold one colour? |  | |
| **D8** | CH7 → 255 |  |  | |
| **D9** | CH5 white → 255, CH8 → 0 | no effect - white stays steady | must be steady | |
| **D10** | CH5 white → 0, CH7 → 0, CH8 → 230 | speed affects sound mode? | music on | |
| **D11** | CH7 → 255 |  | music on | |

## E  Interactions (macro gradual 125, speed 128 unless noted)

What wins when a program and a manual colour, the master, or the strobe are used together?

| ID | Set (DMX value on the console display) | Manual / expected | Watch for | What you see |
| --- | --- | --- | --- | --- |
| **E1** | all channels 0; CH1 master = 255, CH2 red = 255, CH7 = 128, CH8 = 125 | unknown | does the program ignore it, mix with it, or does red win? | |
| **E2** | CH2 red → 0, CH5 white → 255 | unknown |  | |
| **E3** | CH1 master → 0, CH5 white → 0 | unknown | does the master gate programs? | |
| **E4** | CH1 master → 128 | unknown | does the master dim programs? | |
| **E5** | CH1 master → 255, CH6 → 128 | unknown | does CH6 strobe a program? | |
| **E6** | CH8 → 75 | unknown |  | |
| **E7** | CH5 white → 255, CH6 → 0, CH7 → 0, CH8 → 230 | unknown | music on: does white stay on or does sound mode take over? | |
| **E8** | CH5 white → 0, CH7 → 128 | sound colour change | play music, then silence: does it keep changing, hold or go dark? | |

## Answer sheet (photograph or send me this)

| Question | Answer |
| --- | --- |
| Unit shows | d001 / 4001 / other: |
| Did the console display 0–255 or %? Did any fader stay locked after disabling X/Y? | |
| Is CH6 a strobe? First DMX value that flashes: | |
| Does CH6 = 0 give steady light? | |
| Does CH7 change program speed? Which end is fast (0 or 255)? | |
| Bands of CH8 (first value of each behaviour): none / jump or select / gradual / pulse / sound | |
| Does the master gate colours (A10)? Does it dim programs (E3/E4)? | |
| Do manual R/G/B/W override a program (E1/E2)? | |
| Does CH6 strobe a program (E5/E6)? | |
| Sound mode in silence (E8): | |
| Anything that behaved differently from the manual: | |

With these answers I will rewrite the COB SPOT fixture definition properly (names and capability ranges for CH6–CH8) — it currently has CH7 as "UNKNOWN".

---

### Appendix — only if you ever test from a PC with QLC+

`cob-tests.qxw` has the same states as scenes on a Virtual Console page (eight channel sliders on the left, one button per test in a solo frame on the right; each button sets all eight channels). The fixture is patched at address 1 of Universe 1.
