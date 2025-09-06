#!/bin/bash
# CTIR wrapper per statusline cc-sessions (non distruttivo)
# Legge contesto da stdin, delega allo script originale e aggiunge indicatore CTIR inline

ORIG_SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ORIG_SCRIPT="$ORIG_SCRIPT_DIR/statusline-script.orig.sh"

read -r INPUT_JSON
ORIG_OUTPUT=$(echo "$INPUT_JSON" | bash "$ORIG_SCRIPT" 2>/dev/null || true)

LINE1=$(echo "$ORIG_OUTPUT" | sed -n '1p')
LINE2=$(echo "$ORIG_OUTPUT" | sed -n '2p')

# Prende indicatore CTIR
CTIR_INDICATOR=""
if [[ -x "./scripts/claude-code-ctir-indicator.sh" ]]; then
  CTIR_INDICATOR=$(./scripts/claude-code-ctir-indicator.sh inline 2>/dev/null || true)
elif [[ -x "./scripts/ctir-cc-sessions-hook.sh" ]]; then
  CTIR_INDICATOR=$(./scripts/ctir-cc-sessions-hook.sh inline 2>/dev/null || true)
fi
if [[ -z "$CTIR_INDICATOR" ]]; then
  CTIR_INDICATOR="CTIR: Offline"
fi

echo "$LINE1"
if [[ -n "$LINE2" ]]; then
  echo "$LINE2 | $CTIR_INDICATOR"
else
  echo "$CTIR_INDICATOR"
fi
