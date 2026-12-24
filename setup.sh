#!/bin/sh
# Garden Hub setup for a Mac. Safe to run again: it only (re)writes its own files and services.
# Needs: Node 22.6+ (for --experimental-strip-types), Python 3, Google Chrome (still images), ImageMagick, Xcode CLT (swiftc).
# Optional: whatchadoin (habits, steps, to-dos), Plash from the Mac App Store (shows the page as your desktop).
set -e
ROOT=$(cd "$(dirname "$0")" && pwd)
NODE=$(command -v node) || { echo "Install Node 22.6 or newer first."; exit 1; }
PYTHON=$(command -v python3) || { echo "Install Python 3 first."; exit 1; }
cd "$ROOT"
if [ ! -f config.json ]; then cp config.example.json config.json; echo "config.json created: edit the paths if yours differ"; fi
[ -f focus.json ] || cp focus.example.json focus.json
[ -f hub/stickies.json ] || echo "[]" > hub/stickies.json
if command -v swiftc >/dev/null; then
  swiftc -O tools/widget-rects.swift -o tools/widget-rects   # where macOS desktop widgets sit, so notes avoid them
else
  echo "Skipping the widget helper: install Xcode Command Line Tools (xcode-select --install) to let notes avoid desktop widgets."
fi
for name in hub render; do
  label=$([ $name = hub ] && echo works.hammaad.garden-hub || echo works.hammaad.garden-hub.render)
  dest="$HOME/Library/LaunchAgents/$label.plist"
  sed -e "s#__ROOT__#$ROOT#g" -e "s#__HOME__#$HOME#g" -e "s#__NODE__#$NODE#g" -e "s#__PYTHON__#$PYTHON#g" \
    "launchd/$name.plist.template" > "$dest"
  launchctl bootout "gui/$(id -u)/$label" 2>/dev/null || true
  launchctl bootstrap "gui/$(id -u)" "$dest"
done
PORT=$(python3 -c "import json;print(json.load(open('config.json')).get('port',4377))")
echo "Garden Hub runs at http://127.0.0.1:$PORT"
echo "Next: install Plash, add that address, and turn on Browsing Mode when you want to click."
