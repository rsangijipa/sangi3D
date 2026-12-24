#!/bin/bash
# usage: check.sh [NN]  — suite and typecheck side by side; with NN, zips a checkpoint when both pass
W=.superpowers/sdd/2026-12-23-imperio-completo
npx vitest run > "$W/tests.log" 2>&1 & T=$!
npx tsc --noEmit > "$W/tsc.log" 2>&1 & C=$!
wait $T; t=$?; wait $C; c=$?
grep -E "FAIL|Error:|✗|×|Tests |Test Files " "$W/tests.log" | head -30; head -20 "$W/tsc.log"
echo "tests exit $t, tsc exit $c"
if [ -n "$1" ] && [ $t = 0 ] && [ $c = 0 ]; then
  tar -caf "docs/backups/tarefa-$1.tar.gz" --exclude=src/character src data tests tools index.html package.json
  echo "Task $1: complete (checkpoint docs/backups/tarefa-$1.tar.gz, npx vitest run → exit 0 — $(grep -aE ' Tests ' $W/tests.log | sed 's/\x1b\[[0-9;]*m//g' | xargs))" | tee -a "$W/progress.md"
fi
exit $((t + c))
