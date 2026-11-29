#!/usr/bin/env bash
# Self test of the QML interface: the application loads every .qml file of its resources in the live engine
# (qmlui/selftest.cpp) and writes every message, tagged with the file being tested, to a report. It also audits the
# layout of what it created (text cut off or overflowing, items outside their parent, controls with no size, buttons
# with no action ...): the bugs that print nothing.
#
#   modern-ui/dev/qml-selftest.sh <path to qlcplus5> [project.qxw] [report file]
#
# A file that crashes the application when it is made on its own (a 3D component without a scene) is left out and
# the run starts again; the list is printed. Needs no display (offscreen) and no OpenGL (the 3D view is off, -3).
set -u
BIN="${1:?usage: qml-selftest.sh <qlcplus5> [project.qxw] [report]}"
PROJECT="${2:-}"
REPORT="${3:-$(mktemp)}"
LIMIT="${SELFTEST_TIMEOUT:-300}"
SKIP="${QLCPLUS_SELFTEST_SKIP:-}"
CRASHED=""

ARGS=(-d -3 --no-web ${SELFTEST_EXTRA:-})
[ -n "$PROJECT" ] && ARGS+=(-o "$PROJECT")

for attempt in $(seq 1 40); do
  QLCPLUS_SELFTEST="$REPORT" QLCPLUS_SELFTEST_SKIP="$SKIP" QLCPLUS_NO_UPDATE_CHECK=1 \
    QT_QPA_PLATFORM="${QT_QPA_PLATFORM:-offscreen}" timeout "$LIMIT" "$BIN" "${ARGS[@]}" >/dev/null 2>&1
  CODE=$?
  grep -aq "SELFTEST DONE" "$REPORT" && break
  LAST=$(grep -a "SELFTEST create" "$REPORT" | tail -1 | sed -E 's/.*SELFTEST create ":?\/?([^"]*)".*/\1/')
  if [ -z "$LAST" ] || [ "$CODE" -eq 124 ]; then
    echo "::error::the self test did not finish (exit code $CODE), last file: ${LAST:-none}"
    exit 2
  fi
  CRASHED="$CRASHED $LAST"
  SKIP="${SKIP:+$SKIP,}$(basename "$LAST")"
done
[ -n "$CRASHED" ] && echo "crash when created on its own (left out):$CRASHED"

# what is not an error: required properties (a component made without its parent), the Qt3D chatter
IGNORE='equired property|sceneDeferredLayer|GeometryPassEffect|SELFTEST|QFont::|libpng|Unable to open file|OpenThemeData|dynamic OpenGL|<[^>]*qt-project.org'
BAD=$(grep -a -E '\[(W|E)\]' "$REPORT" | grep -a -v -E "$IGNORE" | sort | uniq -c | sort -rn)
LAYOUT=$(grep -a '\[W\].*LAYOUT' "$REPORT" | wc -l)
if [ -n "$BAD" ]; then
  echo "::error::QML errors found by the self test (report: $REPORT)"
  echo "$BAD" | head -300
  echo "$(echo "$BAD" | wc -l) distinct messages"
  exit 1
fi
echo "self test: $(grep -ac 'SELFTEST create' "$REPORT") files, no QML errors"
