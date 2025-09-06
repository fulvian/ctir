#!/bin/bash
# Avvia Claude Code in modalità MCP-only (nessun proxy, nessuna API key Anthropic richiesta qui)

set -euo pipefail

echo "🚀 Avvio Claude Code in modalità MCP-only (no proxy)"
echo "===================================================="

# Non toccare le variabili Anthropic: usiamo la sessione ufficiale di Claude Code
unset ANTHROPIC_BASE_URL 2>/dev/null || true
unset ANTHROPIC_API_URL 2>/dev/null || true

# Build MCP router e genera config pronta
echo "🔧 Build MCP router"
npm run -s mcp:build >/dev/null || true

echo "🧾 Genero file di configurazione MCP (con percorsi assoluti)"
bash scripts/generate-claude-mcp-config.sh || true
GEN_FILE="$(cd "$(dirname "$0")" && pwd)/generated/claude-mcp-config.json"

echo "🧩 MCP disponibile:" 
echo "  • ctir-router-mcp → routing su OpenRouter (LLM esterni)"

echo
ABS_ROOT="$(cd "$(dirname "$0")" && pwd)"
ABS_ROUTER="$ABS_ROOT/mcp/ctir-router-mcp/dist/index.js"

echo "📄 Config MCP per Claude Code (da incollare nelle impostazioni MCP):"
echo "------------------------------------------------------------------"
if [[ -f "$GEN_FILE" ]]; then
  cat "$GEN_FILE"
else
  echo "(file non trovato: $GEN_FILE)"
fi

echo "------------------------------------------------------------------"
echo "Suggerimento: già salvato in: $GEN_FILE (anche in clipboard se disponibile)."

echo
echo "🛈 Flusso consigliato in sessione ufficiale Claude Code:"
echo "  1) Sonnet 4 rimane orchestratore principale nella chat"
echo "  2) Usa gli strumenti MCP per deleghe mirate (analisi, test, refactor)"
echo "  3) 'ctir-router-mcp' sceglie e chiama i modelli esterni (OpenRouter)"
echo "  4) Tutte le deleghe esterne passano da OpenRouter via 'ctir-router-mcp'"

echo
echo "✅ Pronto. Avvia ora 'claude' dalla tua app/CLI e aggiungi i server MCP."
