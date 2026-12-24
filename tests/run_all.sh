#!/bin/sh
# Runs the whole test suite and writes out/report.html. Optional arguments: the app folder (default: the folder above), a version name.
set -e
cd "$(dirname "$0")"; mkdir -p out
APP=${1:-..}
node node_tests.js "$APP/js/physics.js"
node node_extra.js "$APP/js/physics.js"
node export_values.js "$APP/js/physics.js"
python3 ref_tests.py
python3 ref_extra.py
python3 browser_tests.py "$APP"
python3 app_tests.py "$APP"
python3 make_report.py "$APP" "$2"
python3 revision_tests.py "$APP"
echo "report: $(pwd)/out/report.html"
