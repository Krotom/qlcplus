# QLC+ tutorials (for this rig)

Menu names below are the ones in QLC+ 5. If a label is slightly different on your screen, look for the nearest match. The left sidebar has the main tabs:
**Fixtures & Functions**, **Virtual Console**, **Simple Desk**, **Show Manager**, **Input/Output**.

The order below is the order that makes sense to learn them in. Each one takes 5-10 minutes.

---

## 0. The idea in one minute

- A **fixture** is a light you have patched (given a universe and a DMX address).
- A **function** is anything that makes lights do something: a Scene (one look), a Chaser (a list of scenes), an EFX (movement), an RGB Matrix, an Audio file, a Show (a timeline of other functions).
- The **Virtual Console** is your control surface: buttons, sliders and pads that start and control functions.
- **Simple Desk** is a plain fader desk, for testing channels by hand.

Everything is built from fixtures, then functions, then the console or a show.

---

## 1. Patch a fixture

1. **Fixtures & Functions** tab, **Fixture Manager** panel, press **+**.
2. Pick the manufacturer and model (for example *COB SPOT 80* or *MOVILED BEAM 150*), then the **mode** (the number of channels must match what the light is set to).
3. Set **Universe** and **Address** (the DMX start address on the light's display), and **quantity** if you have several in a row.
4. Make sure the addresses do not overlap: an 8-channel light at address 1 uses channels 1-8, so the next one starts at 9.

Test it: open **Simple Desk**, move the fader for the channel you expect to be the master, and watch the light.

---

## 2. A Scene (one look)

1. In the Function Manager press **+** and choose **Scene**.
2. Select the fixtures you want in the scene and set their channels (colour, dimmer, position).
3. Name it clearly: "Red full", "Warm wash", "Beams down".
4. Tip: make one scene for each colour you will use. They are the building blocks for everything else.

---

## 3. A Chaser (a sequence of scenes)

1. **+** then **Chaser**.
2. Add steps (your scenes) in order.
3. Set **Fade in** and **Hold** per step (or for all of them): a short fade with a long hold gives a gentle change, no fade with a short hold gives a hard flash.
4. Run order: **Loop** (repeat), **Single shot**, **Ping pong**, **Random**.
5. Direction and speed can be set once for the whole chaser.

Tip: for a "beat" feel at 120 BPM, one step per beat means a hold of 500 ms.

---

## 4. An EFX (movement for moving heads)

1. **+** then **EFX**.
2. Add your moving heads. Choose a pattern (**Circle**, **Eight**, **Line**, **Diamond**...).
3. Set **width, height, x/y offset** (the size and the centre of the shape), and **speed**.
4. With several heads, use the **fixture order / phase** setting so they are offset from each other (a fan or a wave).
5. Run it from the Function Manager to see it live before putting it on the console.

---

## 5. The Virtual Console

1. Open **Virtual Console**. Add widgets with the toolbar: **Button**, **Slider**, **Frame**, **Solo Frame**, **Cue List**, **XY Pad**, **Audio Triggers**.
2. For a **Button**: open its properties and pick the **function** it starts. Set the mode to **Flash** if you want it to work only while pressed.
3. Put buttons that must exclude each other (colours, positions) in a **Solo Frame**. Pressing one stops the previous one.
4. For a **Slider**: set its mode to **Level** (direct channel level), **Playback** (function intensity) or **Submaster** (scales a group).
5. Your patched build adds **mute / solo** per widget, and the XY pad's **floor control** (see the project README) to aim beams at points on the stage floor.

Tip: keep the Virtual Console in **Operate** mode while running a show, and in **Design** mode only while arranging widgets.

---

## 6. A Show (a timeline against a song)

This is the one that is worth trying with `practice-song.wav`.

### 6a. Add the song as an Audio function
1. Function Manager, **+**, **Audio**.
2. Choose the file `practice-song.wav` (in this folder). Name it "Practice song".
3. Check the duration: it should say 40 seconds.

### 6b. Make the building blocks first
Make a few small functions before touching the timeline (see sections 2-4):
- Scenes: `Dark`, `Red`, `Blue`, `White`, `Warm`
- A fast chaser `Colour chase` (red, green, blue, 1 step per beat)
- A moving EFX `Circle` (for the beams)
- A `Strobe` scene (white at a flashing speed, if your fixtures have a strobe channel)

### 6c. Build the timeline
1. Open **Show Manager**.
2. Create a new show (the "+" or "New show" button). Name it "Practice show".
3. Set the **time division** to **BPM 4/4, 120 BPM** if the option is there. This makes the grid snap to beats, which is the easiest way to line things up with the song.
4. Add a **track** for the music and drag "Practice song" onto it at 0:00.
5. Add one track per kind of thing: **Colours**, **Beams**, **Flashes**.
6. Drag functions from the Function Manager onto the tracks at the right times (use the map below). Drag the right edge of a block to change its length.
7. Press **Play** (or **Space**). The line follows the song and the clock shows elapsed / total time. Click the ruler to jump there, even while playing, and press **Home** to go back to the start. Stop and adjust anything that is early or late. Zoom in for fine placement.

### 6d. A map of the song to build against

The song is 120 BPM: one beat is 0.5 s, one bar is 2 s, and the chords change every 4 s.

| Time | Bar | What you hear | A good lighting idea |
|---|---|---|---|
| 0:00-0:04 | 1-2 | pad and a soft hi-hat on the off-beats | `Dark`, then fade up `Warm` slowly |
| 0:04-0:08 | 3-4 | steady hi-hats, no kick yet | `Blue`, beams `Circle` slow |
| 0:08-0:14 | 5-7 | kick on every beat starts, bass enters | `Colour chase` at one step per beat |
| 0:14-0:16 | 8 | white-noise riser | fade everything up to `White`, chase faster |
| 0:16 | 9, beat 1 | **the drop**: crash, snare, bass, arpeggio | hard cut to `Red`, `Strobe` for one bar |
| 0:16-0:32 | 9-16 | full groove, snare on beats 2 and 4 | colour change every 4 s with the chords, beams `Circle` or `Eight` fast |
| 0:32 | 17, beat 1 | last kick, everything else drops out | `Dark` immediately |
| 0:32-0:40 | 17-20 | pad only, fading out | slow `Warm`, fade to black by 0:40 |

Chord changes (to change colour on) are at 0:00, 0:04, 0:08, 0:12, 0:16, 0:20, 0:24, 0:28, 0:32, 0:36.

### 6e. A ready-made version to open and take apart

`practice-show.qxw` (in this folder) is your stage project with this plan already laid out in the Practice Show: the colours on **Colors**, the beams on **Beams** and **Movement**, the strobe on **Flashes**. Open it, press Play, then change things. It was made from `stage.qxw` by `make-practice-show.js` (run `node tutorials/make-practice-show.js` to rebuild it; `stage.qxw` is never changed).

What it shows, and the things that bite:

* **Each scene carries its own fade.** *Warm* fades in over 4 s, *White* in over 2 s and out in 0 s, the *Drop ...* scenes cross over in half a second, and *Drop red* comes in at 0 (the hard cut).
* **A scene fades in from what is lit at that moment, not from black.** To get a real blackout before something fades in (the outro at 0:32), leave a gap on the timeline: it starts at 0:32.5.
* **Nothing running is darkness.** A scene with every channel at 0 (*Dark*) cannot darken anything, because master and colour channels take the highest value. The lights go dark when the last item ends.
* **Strobe, speed, macro and other non-intensity channels stay where they were left.** The *Strobe* scene turns the strobe on, and the *Strobe off* item at 0:18 turns it off again. Without it the strobe stays on to the end.
* **Fade tails run past the item's end.** The outro item ends at 0:36 because its 4 s fade-out has to finish on 0:40, when the song does.

Checked by playing the show without sound and reading the DMX output at 28 moments (0:00 to 0:40): the crossfades, the hard cuts at 0:16 and 0:32, the strobe going on and off, and the lights being out at 0:40. Not checked on real lights or with the sound.

---

## 7. Triggering a show or a chaser from the console

- Put a **Button** on the Virtual Console and attach the **Show** (or any function) to it. Press it in Operate mode to start the show with the music.
- A second button set to **Stop all functions** (the "Stop all" button on the Virtual Console toolbar) is a panic button. Make that one big and red.

---

## 8. Audio Triggers (lights that react to sound)

1. Virtual Console, add **Audio Triggers**.
2. Choose the audio input (a microphone or line input) in **Input/Output** if needed.
3. Set the number of **bars** (frequency bands). Each bar can be attached to a **function** or a **Virtual Console widget** (like a button or a slider).
4. Attach the lowest band to a white flash and the high band to a quick colour change. Turn the threshold up until it only reacts on the kick.

---

## 9. Testing an unknown fixture channel (the COB spot's two unknown channels)

1. Patch the fixture and open **Simple Desk**.
2. Set all channels to 0, then set **only the master** to 255 (for example channel 1) and red to 255 so you can see the light is on.
3. Move **one unknown channel at a time** to 0, 32, 64, 96, 128, 160, 192, 224 and 255, holding each value for a few seconds. Write down what you see at each value.
4. Do this for the macro channel too (colour cycling, then sound mode at the top of the range): note the value where the behaviour changes.
5. Put the results into the fixture definition afterwards (Fixture Editor, **Channels** and **Modes**).

Keep a table like this:

| Channel | Value | What happened |
|---|---|---|
| 6 | 0 | nothing |
| 6 | 32 | ... |

---

## 10. Saving and safety

- **Save often**. QLC+ asks when you quit or open another project, and (in your patched build) it lists what changed.
- Your patched build also keeps **backups** of the project automatically.
- Never run a new show at full intensity first. Test at a low master level.
