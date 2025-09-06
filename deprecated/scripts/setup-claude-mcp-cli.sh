#!/bin/bash
# Configura automaticamente i server MCP nella CLI di Claude
# - Aggiunge ctir-router-mcp (OpenRouter) leggendo OPEN_ROUTER_API_KEY da .env

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ABS_ROUTER="$ROOT_DIR/mcp/ctir-router-mcp/dist/index.js"

echo "🔍 Verifica CLI 'claude' nel PATH..."
if ! command -v claude >/dev/null 2>&1; then
  echo "❌ CLI 'claude' non trovata nel PATH. Apri Claude Desktop e assicurati che l'eseguibile 'claude' sia installato."
  echo "   In alternativa, usa l'interfaccia grafica per incollare la config generata in: $ROOT_DIR/generated/claude-mcp-config.json"
  exit 2
fi

echo "📦 Verifica build MCP (router)…"
if [[ ! -f "$ABS_ROUTER" ]]; then
  echo "  ⮡ Install deps MCP (best-effort)"
  (cd "$ROOT_DIR" && npm run -s mcp:install >/dev/null || true)
  echo "  ⮡ Build MCP router (best-effort)"
  (cd "$ROOT_DIR" && npm run -s mcp:build >/dev/null) || echo "  ⮡ Build non riuscita, procedo con quanto disponibile"
fi

echo "🔐 Lettura chiave OpenRouter da .env (se presente)..."
OPEN_ROUTER_API_KEY=""
if [[ -f "$ROOT_DIR/.env" ]]; then
  OPEN_ROUTER_API_KEY=$(grep -E '^OPEN_ROUTER_API_KEY=' "$ROOT_DIR/.env" | head -n1 | cut -d'=' -f2- || true)
fi

echo "(modalità OpenRouter-only: nessun server MCP locale configurato)"
if [[ -n "$OPEN_ROUTER_API_KEY" && -f "$ABS_ROUTER" ]]; then
  echo "➕ Configuro server MCP: ctir-router-mcp (scope: user)"
  # Evita di stampare la chiave nei log
  claude mcp add ctir-router-mcp \
    --scope user \
    --env OPEN_ROUTER_API_KEY="$OPEN_ROUTER_API_KEY" \
    -- node "$ABS_ROUTER"
else
  if [[ -z "$OPEN_ROUTER_API_KEY" ]]; then
    echo "⚠️  OPEN_ROUTER_API_KEY non trovata in .env. Salto ctir-router-mcp."
  fi
  if [[ ! -f "$ABS_ROUTER" ]]; then
    echo "⚠️  ctir-router-mcp dist non trovato: $ABS_ROUTER — esegui npm run mcp:install && npm run mcp:build con rete attiva."
  fi
fi

echo "📋 Elenco server MCP registrati:"
claude mcp list || true

echo "✅ Configurazione MCP completata."
