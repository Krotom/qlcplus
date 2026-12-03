#!/usr/bin/env bash
# AppImage library check: fails when a Qt library that the application needs is not inside the AppImage.
# Such a library is then taken from the system of the user. With another Qt version (Fedora has a newer one than the
# AppImage) that fails with "Qt_6.xx_PRIVATE_API not found": QtQuick.Effects does not load and the window stays white,
# the Wayland platform plugin does not load. The build machine has no other Qt, so the other tests do not see it.
#
#   modern-ui/dev/appimage-libs.sh <AppImage>
set -u
APPIMAGE="$(readlink -f "${1:?usage: appimage-libs.sh <AppImage>}")"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
cd "$WORK" && "$APPIMAGE" --appimage-extract >/dev/null
ROOT="$WORK/squashfs-root"

# what the interface imports (qmlui/qml): QtQuick, Controls, Layouts, Dialogs, Effects, Qt.labs.platform, and the
# platform plugins
CHECK=(
  usr/bin/qlcplus5
  usr/plugins/platforms/libqxcb.so
  usr/plugins/platforms/libqwayland.so
  usr/bin/QtQuick/Effects/libeffectsplugin.so
  usr/bin/Qt/labs/platform/liblabsplatformplugin.so
  usr/bin/QtQuick/Controls/Basic/libqtquickcontrols2basicstyleplugin.so
  usr/bin/QtQuick/Layouts/libqquicklayoutsplugin.so
  usr/bin/QtQuick/Dialogs/libqtquickdialogsplugin.so
)
export LD_LIBRARY_PATH="$ROOT/usr/lib/x86_64-linux-gnu:$ROOT/usr/lib"
FAIL=0
for f in "${CHECK[@]}"; do
  if [ ! -e "$ROOT/$f" ]; then echo "::error::$f is not in the AppImage"; FAIL=1; continue; fi
  # a Qt library that is missing, or that is found outside of the AppImage
  BAD="$(ldd "$ROOT/$f" 2>&1 | grep -E 'libQt6[A-Za-z0-9]*\.so' | grep -v "=> $ROOT/" || true)"
  if [ -n "$BAD" ]; then
    echo "::error::$f uses Qt libraries from outside of the AppImage:"
    echo "$BAD"
    FAIL=1
  fi
done
[ "$FAIL" -eq 0 ] && echo "all Qt libraries of the checked plugins are inside the AppImage"
exit "$FAIL"
