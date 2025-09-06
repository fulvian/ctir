#!/bin/bash
# Avvia Claude in modalità MCP-only e commuta automaticamente al proxy CTIR
# se la sessione ufficiale mostra "5-hour limit reached"

set -euo pipefail

LOG_DIR="${TMPDIR:-/tmp}"
TS_FILE="$LOG_DIR/ctir-claude.typescript"
FALLBACK_FLAG="$LOG_DIR/ctir-fallback.flag"

echo "🚀 Avvio intelligente Claude Code (MCP-only → auto-fallback CTIR)"
echo "==============================================================="

# 1) Prepara CTIR (serve per il fallback)
echo "🔍 Verifica CTIR..."
if ! curl -s http://localhost:3001/health >/dev/null 2>&1; then
  echo "⏳ Avvio CTIR in background..."
  npx tsx src/index.ts >/dev/null 2>&1 &
  sleep 5
fi
if curl -s http://localhost:3001/health >/dev/null 2>&1; then
  echo "✅ CTIR attivo"
else
  echo "⚠️  CTIR non avviato (il fallback proverà comunque a commutare)"
fi

# 2) MCP router config pronta (best-effort)
if [[ -x scripts/generate-claude-mcp-config.sh ]]; then
  bash scripts/generate-claude-mcp-config.sh >/dev/null 2>&1 || true
fi

# 3) Avvia Claude in MCP-only (nessun proxy Anthropic)
unset ANTHROPIC_API_KEY 2>/dev/null || true
unset ANTHROPIC_BASE_URL 2>/dev/null || true
unset ANTHROPIC_API_URL 2>/dev/null || true

rm -f "$TS_FILE" "$FALLBACK_FLAG" 2>/dev/null || true

# Se la CLI non ha ANTHROPIC_API_KEY, non può inviare richieste alla API ufficiale.
# In tal caso partiamo subito con il proxy CTIR (OpenRouter), impostando env coerenti.
if [[ -z "${ANTHROPIC_API_KEY:-}" ]]; then
  echo "🟡 Nessuna ANTHROPIC_API_KEY rilevata → avvio diretto con proxy CTIR"
  export ANTHROPIC_BASE_URL="http://localhost:3001"
  export ANTHROPIC_API_URL="http://localhost:3001"
  export ANTHROPIC_API_KEY="ctir-proxy-token"
  exec claude
fi

echo "🟢 Modalità MCP-only: avvio Claude con PTY monitorato"

# Avvia 'claude' in PTY e registra l'output su file typescript
# Compatibilità macOS (BSD script usa -F, non -f)
SCRIPT_FLAGS="-q -F"
if script -h 2>&1 | grep -q "-f"; then
  SCRIPT_FLAGS="-q -f"
fi

script $SCRIPT_FLAGS "$TS_FILE" claude &
CLAUDE_PID=$!

echo "📝 Log PTY: $TS_FILE"

# 4) Monitor: se compare la stringa di limite, commuta automaticamente
(
  trap 'exit 0' TERM INT
  echo "👀 Monitor limite attivo..."
  # Aspetta finché il file non esiste
  for i in {1..50}; do
    [[ -f "$TS_FILE" ]] && break
    sleep 0.1
  done
  # Monitora il log in tempo reale
  tail -n +1 -F "$TS_FILE" 2>/dev/null | while IFS= read -r line; do
    if echo "$line" | grep -qi "5-hour limit reached"; then
      echo "🛑 Limite rilevato → commuto su CTIR proxy"
      touch "$FALLBACK_FLAG" 2>/dev/null || true
      kill "$CLAUDE_PID" 2>/dev/null || true
      break
    fi
  done
) &

# Attendi il processo principale
wait "$CLAUDE_PID" || true

# Se richiesto fallback, rilancia in foreground con proxy CTIR
if [[ -f "$FALLBACK_FLAG" ]]; then
  echo "🔁 Riavvio Claude con proxy CTIR attivo (foreground)"
  export ANTHROPIC_BASE_URL="http://localhost:3001"
  export ANTHROPIC_API_URL="http://localhost:3001"
  unset ANTHROPIC_API_KEY 2>/dev/null || true
  exec claude
fi

exit 0
