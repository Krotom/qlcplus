#!/usr/bin/env bash
# QML smoke test: starts the application with a project, without a screen, lets it run for a few seconds and fails
# when the log has a QML error (a name that is not defined, a call of something that is not a function, a binding loop ...).
# Errors like these only show on the console, the application keeps running with a part of the interface broken.
#
#   modern-ui/dev/qml-smoke.sh <path to qlcplus5> [project.qxw] [seconds]
#
# Run in CI after the Linux build (.github/workflows/_build.yml). It needs no OpenGL: the 3D view is turned off (-3).
set -u
BIN="${1:?usage: qml-smoke.sh <qlcplus5> [project.qxw] [seconds]}"
PROJECT="${2:-}"
SECONDS_TO_RUN="${3:-20}"
LOG="$(mktemp)"

ARGS=(-d -3 --no-web)
[ -n "$PROJECT" ] && ARGS+=(-o "$PROJECT")

echo "starting: $BIN ${ARGS[*]}"
QT_QPA_PLATFORM="${QT_QPA_PLATFORM:-offscreen}" QT_FATAL_WARNINGS=0 \
  timeout "$SECONDS_TO_RUN" "$BIN" "${ARGS[@]}" >"$LOG" 2>&1
CODE=$?

# 124 is the timeout stopping a program that was still running: what we want
if [ "$CODE" -ne 124 ] && [ "$CODE" -ne 0 ]; then
  echo "::error::the application stopped by itself with exit code $CODE"
  tail -40 "$LOG"
  exit 1
fi

PATTERN='ReferenceError|TypeError|is not a function|is not defined|is not a type|Binding loop detected|Unable to assign|Cannot assign|Cannot read property|module ".*" is not installed|Failed to load component|Error loading|qrc:.*: (error|Error)'
if grep -a -E "$PATTERN" "$LOG" | sort | uniq -c | sort -rn | head -30 | grep -q .; then
  echo "::error::QML errors in the log:"
  grep -a -E "$PATTERN" "$LOG" | sort | uniq -c | sort -rn | head -30
  exit 1
fi

echo "no QML errors in $(wc -l <"$LOG") lines of log"
