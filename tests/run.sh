#!/bin/bash
# Rebuild, then run every regression script. Screenshots go to tests/out/.
set -e
cd "$(dirname "$0")/.."
python3 build.py >/dev/null
cp index.html HAKOT.html
mkdir -p tests/out
python3 tests/mktest.py index.html tests/out/test.html >/dev/null
fail=0
for t in t3b t4 t5 t6 inc nav2 bg2 signup report; do
  if node tests/$t.js > tests/out/$t.txt 2>&1; then echo "PASS $t"; else echo "FAIL $t (see tests/out/$t.txt)"; fail=1; fi
done
exit $fail
