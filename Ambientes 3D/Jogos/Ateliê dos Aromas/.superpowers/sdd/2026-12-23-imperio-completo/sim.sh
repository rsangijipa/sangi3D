#!/bin/bash
# sim.sh RUNS — the four styles in parallel processes
for st in equilibrado precoAlto precoBaixo poucoAtendimento; do
  STYLES=$st SIM_RUNS=$1 npx vitest run --dir .superpowers/sdd/2026-12-23-imperio-completo --reporter=basic 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E "travou|rror" &
done; wait
