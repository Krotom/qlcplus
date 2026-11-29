# Design system: "Pro console, dark"

One look for both front ends: the web UI in `public/` and the native QLC+ 5 QML app (`qmlui/`, patched source). Anything below is the single
source of truth: change a value here, then in `public/assets/css/tokens.css` and `qmlui/qml/UISettings.qml` / `qlcplusUiStyle.json`.

## Principles

1. **Consoles are read at a glance, in the dark, with a finger or a mouse.** Flat panels, high contrast, no glow, no gradients on controls, no
   decorative shadows. State is carried by colour *and* a second cue (shape, text, icon), never by colour alone.
2. **One way to do each thing.** Every page has the same frame: top bar (nav, page title/toolbar slot, global controls, status), optional left rail,
   content. Every editable value uses the same control and the same keys (see *Editing*). No page invents its own button, field, dialog or toggle.
3. **Output safety is always visible.** Anything that can send DMX shows whether it is live, muted or silenced. Muting is one tap, never buried.
4. **Dense but touchable.** 36 px minimum control height (44 px on touch), 8 px spacing grid, 6 px corner radius.

## Tokens

| Role | Token | Value |
| --- | --- | --- |
| App background | `bg` | `#0c0e11` |
| Panel | `panel` | `#13171c` |
| Raised control / card | `raised` | `#1b2027` |
| Hover | `hover` | `#242b34` |
| Line (hairline) | `line` | `#2a313b` |
| Strong line / focus ring base | `line-strong` | `#3a4450` |
| Text | `text` | `#e8ecf1` |
| Secondary text | `dim` | `#8e98a6` |
| Disabled text | `faint` | `#5b6572` |
| Accent (selection, primary action, focus) | `accent` | `#3ea6ff` |
| Accent pressed | `accent-press` | `#1f6fbf` |
| Live (running / output on) | `live` | `#2fd68b` |
| Solo | `solo` | `#ffb020` |
| Muted / cut / destructive | `cut` | `#ff4d5e` |
| Text on accent/live/solo/cut fills | `on-fill` | `#07090b` |

Light theme (web only, optional): same roles, `bg #eef1f5`, `panel #ffffff`, `raised #f3f5f8`, `line #d5dbe3`, `text #14181d`, `dim #5a6572`;
`accent #1672d6`, `live #0f9d63`, `solo #c27a00`, `cut #d6303f`.

Type: UI font stack `Inter, "Segoe UI", system-ui, sans-serif` (native: Roboto Condensed stays the app font). Sizes 12 / 14 / 16 / 20 px.
Numbers (DMX values, times, positions) use tabular figures. Radius: 6 px controls, 8 px panels, 999 px only for status dots.
Motion: 120 ms ease-out for state changes only. Nothing animates continuously.

## State colours

* **Live / on**: `live` fill or bar. **Selected / focused**: 2 px `accent` outline. **Solo**: `solo`. **Muted / cut**: `cut` fill on the control,
  the widget itself dimmed to 45 % with a diagonal hatch overlay so it reads as muted even in greyscale. **Disabled (frame enable off)**: dimmed,
  no hatch.

## Output mute / solo (Virtual Console widgets)

Every VC widget (button, slider, knob, XY pad, speed dial, cue list, frame, solo frame, audio triggers, animation, clock, label) can be:

* **Muted**: it writes no DMX, starts and stops no functions, and ignores input until unmuted. State is runtime only (not saved in the .qxw).
* **Solo**: while any widget is soloed, every widget that is not soloed, not inside a soloed frame and not the parent of a soloed widget is *silenced*.
* **Silenced** = muted, or inside a muted frame, or cut by another widget's solo. A frame's mute silences its children.

Corner control on each widget: two small buttons, **M** (mute, `cut`) and **S** (solo, `solo`). Always visible on the widget in the web UI, at 28 px, 60 %
opacity when idle; full opacity and filled when active. A top-bar control **Mute all** (toggle) and **Clear** (unmute and unsolo everything) sits in the
Control page toolbar.

### Protocol (websocket text frames, `|` separated)

| Direction | Message | Meaning |
| --- | --- | --- |
| client → QLC+ | `<id>\|WIDGET_MUTE\|<0\|1>` | set the widget's mute flag |
| client → QLC+ | `<id>\|WIDGET_SOLO\|<0\|1>` | set the widget's solo flag |
| client → QLC+ | `VC_MUTE_ALL\|<0\|1>` | `1` mutes every widget; `0` clears all mute and solo flags |
| QLC+ → client | `<id>\|WIDGET_STATE\|<muted>\|<solo>\|<silenced>` | sent for every widget whose flags or effective state changed, each flag `0` or `1` |

`/vc.json` carries the same three booleans on each widget as `muted`, `solo`, `silenced` (all `false` when the patched QLC+ is not running, which is
also how the UI detects whether the server supports it: if a widget has no `muted` key at all, hide the M/S controls).

Silencing rule, for the mock server and the real one: let `up(W)` be W and its ancestors. `muted_eff(W) = any(muted of up(W))`.
`anySolo` = some widget has `solo`. A widget `lives_by_solo` if W or an ancestor is soloed, or any descendant is soloed.
`silenced(W) = muted_eff(W) or (anySolo and not lives_by_solo(W))`.

## Editing (all pages, both front ends)

* Click or tap a value to edit it in place. `Enter` commits, `Esc` cancels. No modal dialogs for single values.
* Destructive actions (delete, reset universe) ask once, with the exact object named, and offer Undo for 8 s afterwards where the server allows.
* Every list has the same affordances: filter box at the top, hover row actions on the right, `Delete`/`Enter`/arrow keys.
* Settings groups are cards of label : control rows, labels left, controls right, one control per row; the same card is used for universes, audio, project.
* Toggles are switches; choices of 2–4 options are segmented controls; longer lists are dropdowns. Nothing else.

## Layout shell (web)

Top bar, 52 px: brand mark, nav as **icon + label** tabs (labels hidden under 720 px), page toolbar slot (centre), global controls (right: Mute-all/Clear on
Control, theme, connection status). Under 720 px the nav moves to a bottom tab bar. Content pages share a 1200 px max width except Control (fits to screen)
and Simple Desk (full width).

## Web UI implementation notes (deviations from the text above, and why)

* **Toolbar is its own row.** The "toolbar slot" is a 44 px row directly under the 52 px top bar, not the centre of the top bar. With five labelled tabs,
  Mute all / Clear, theme and status in one 52 px bar nothing fits at 1280 px; a second row keeps the nav stable and gives page controls room to wrap.
  Content pages align the toolbar with their 1200 px column (`.toolbar:not(.wide)`); Control and Simple Desk use the full width.
* **Nav labels.** Top-bar tabs show icon + label above 960 px and icon only from 720 to 960 px; the phone bottom bar (under 720 px) keeps icon + label,
  because icon-only bottom tabs are hard to hit.
* **Mute all / Clear live in the top bar's global slot** on Control (hidden when the server has no mute/solo), not in the toolbar row.
* **M / S corner buttons** are top right. Widgets whose own content would sit under them (slider, XY pad, cue list, speed dial) get 34 px of top padding;
  widgets under 100 x 60 px use 22 px buttons. Frames with a header put them in the header (`padding-right: 68px`).
* **Choice controls:** universe pickers are segmented controls up to 4 universes and a dropdown beyond that.
* **Undo (8 s toast)** exists for: Simple Desk *Reset universe* and *Release channel*, Keypad *Reset universe* (restores the manual values that
  were overriding at the time), Functions *Stop all*. Other server-side changes (routing in Settings) apply immediately and cannot be undone by the UI.
* **Light theme:** `--on-fill` is white (the dark value would be unreadable on the darker light-theme accent colours).

## Native app (QLC+ 5 QML UI) specifics

The tokens above live in `qmlui/qml/UISettings.qml` (`bgStronger` = `bg`, `bgStrong` = `panel`, `bgMedium` = `raised`, `bgControl` = control face, `lineColor` = `line`,
`fgMain`/`fgLight`/`fgMedium` = `text`/`dim`, `highlight` = `accent`, `liveColor`, `soloColor`, `cutColor`, `onFillColor`, `controlRadius`). Use those, never literal colours.

* **No skeuomorphic art.** No gradients on controls, no raster icons for chrome. Icons are monochrome: Font Awesome glyphs (`FontAwesome.fa_*`, see
  `FontAwesomeVariables.qml`) or `IconButton` images (tinted flat automatically). Only content may be coloured (fixture colours, function type dots, widgets' own colours).
* **Windows and panels** are a flat `panel` surface with a 40-px header strip (`raised`, title left in 16 px bold `text`, actions right), 1 px `line` between regions, 8 px grid
  (`UISettings.listItemHeight` multiples). Section headers (`SectionBox`) are a quiet `raised` strip with an accent tick, not a coloured bar.
* **Lists**: 36-px rows, hover `hover`, selected row `accent` at 18 % fill plus a 3 px accent edge on the left, zebra striping off. Every list gets a filter field when it can
  exceed ~10 rows. F2 renames, Delete deletes (asks once), Enter opens.
* **Dialogs and popups**: 8 px radius, `panel` fill, `line-strong` border, 40-px header, buttons right-aligned (primary `accent` fill, others `raised`), Esc cancels.
* **State**: running/live = `live`, selected = `accent`, solo = `solo`, muted/destructive = `cut`. Never rely on colour alone (add a dot, icon or text).
* **Density**: default text 14 px equivalent (`UISettings.textSizeDefault`), minimum touch target `UISettings.iconSizeMedium`.

## Rebuild pass: Fixtures, palette, safety strip (web)

Deviations and decisions of the second web pass:

* **Fixtures** is a new page (nav: Control, Fixtures, Simple Desk, Keypad, Functions, Settings). The default view lists every fixture once with its groups as tags; the *Groups* view
  repeats a fixture in each group that contains it (rows stay in sync). A group that holds every fixture is not shown as a tag.
* **Safety strip** (Blackout, Stop all) lives in the top bar next to the page's own global controls, 28 px high, icon-only below 960 px. Blackout on = `cut` fill on the button and a 2 px `cut`
  line under the top bar, so the state reads from across the room without relying on the button colour alone.
* **Command palette / help**: flat 8 px panel at 12 vh from the top (6 vh on phones), 40-px rows, active row `accent` at 16 % with a 3 px accent edge, no blur or shadow glow.
  Shortcut hints are mono `kbd` chips. Page-specific commands are registered per page with `shell.addCommands()`.
* **Skeletons** are the one animation exception (a 1.2 s shimmer on loading rows); they respect `prefers-reduced-motion`.
* New shared classes in `app.css`: `.badge.warn`, `.badge.bad`, `.skeleton`, `kbd`, `.safety*`, `.pal*`, `.help*`.
