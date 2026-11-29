# Changelog

What changed in this fork of QLC+ (the modern UI and the patched QLC+ 5). Releases are tagged `v5.4.0-modern.N`
and are found in the application itself: Actions → Check for updates.

## 5.4.0-modern.2

### Added
* **Keyboard shortcuts** dialog (`F1`, Actions menu, command palette) listing every key in one place.
* New keys: `Ctrl+.` stop all, `Ctrl+Y` redo, `Ctrl+PgUp` / `Ctrl+PgDn` previous / next screen, `Ctrl+F` goes to the
  filter of the function list, `Space` runs / stops the selected functions.
* Simple Desk keypad: `↑` / `↓` walk through the command history, which is kept between sessions.
* **Grand Master** chip in the top bar, shown only when the Grand Master is below 100% (click to bring it back).
* The 3D view settings (quality, smoke, ambient light, FPS counter) are kept between sessions.
* The web interface can be installed on a phone (web app manifest).
* About dialog shows the modern UI release and the repository.
* `QLCPLUS_SELFTEST=<report>`: development self test that loads every QML file in the live engine and audits the
  layout (see `modern-ui/dev/qml-selftest.sh`).

### Fixed
* Four ReferenceErrors at startup from the bottom panel of the Fixtures & Functions screen, and the zoom / settings
  buttons that called functions a view did not have.
* Binding loops: the universe grid (`gridData`), the fixture group list, the fixture group editor grid height.
* Texts of the interface were half in Turkish and half in English when the system language had no QLC+ translation.
* Update check: clear message when TLS is not available, link to the release page.

## 5.4.0-modern.1

First release: patched QLC+ 5 (GPU choice and 3D performance, blackout sync, safer keypad with a shared parser, update
check), the modern web interface, and the CI / release workflows.
