#!/bin/bash
# Script di diagnostica CTIR per identificare problemi comuni

set -euo pipefail

CYAN='\033[0;36m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; NC='\033[0m'
log()  { echo -e "${CYAN}ℹ️  $1${NC}"; }
ok()   { echo -e "${GREEN}✅ $1${NC}"; }
warn() { echo -e "${YELLOW}⚠️  $1${NC}"; }
err()  { echo -e "${RED}❌ $1${NC}"; }

echo -e "${CYAN}"
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║                    🔍 CTIR Diagnostics                       ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo -e "${NC}"

# 1. Verifica prerequisiti
log "1. Verifica prerequisiti..."
command -v node >/dev/null 2>&1 && ok "Node.js: $(node --version)" || err "Node.js non trovato"
command -v npm >/dev/null 2>&1 && ok "npm: $(npm --version)" || err "npm non trovato"
command -v curl >/dev/null 2>&1 && ok "curl disponibile" || err "curl non trovato"
command -v jq >/dev/null 2>&1 && ok "jq disponibile" || warn "jq non trovato (opzionale per JSON parsing)"

# 2. Verifica file di configurazione
log "2. Verifica configurazione..."
if [[ -f ./.env ]]; then
  ok "File .env presente"
  if grep -q "OPEN_ROUTER_API_KEY" ./.env; then
    key=$(grep "OPEN_ROUTER_API_KEY" ./.env | cut -d'=' -f2 | tr -d ' ')
    if [[ -n "$key" ]]; then
      ok "OPEN_ROUTER_API_KEY configurata: ${key:0:4}…${key: -4}"
    else
      err "OPEN_ROUTER_API_KEY vuota in .env"
    fi
  else
    err "OPEN_ROUTER_API_KEY non trovata in .env"
  fi
else
  err "File .env non trovato"
fi

# 3. Verifica CTIR attivo
log "3. Verifica CTIR..."
if curl -s http://localhost:3001/health >/dev/null 2>&1; then
  ok "CTIR attivo su porta 3001"
  
  # Verifica debug OpenRouter
  if command -v jq >/dev/null 2>&1; then
    debug_info=$(curl -s http://localhost:3001/debug/openrouter 2>/dev/null || echo '{"error":"unreachable"}')
    if echo "$debug_info" | jq -e '.present == true' >/dev/null 2>&1; then
      ok "OpenRouter API key valida"
      if echo "$debug_info" | jq -e '.remote.ok == true' >/dev/null 2>&1; then
        ok "OpenRouter API raggiungibile"
      else
        err "OpenRouter API non raggiungibile: $(echo "$debug_info" | jq -r '.remote.statusText // "unknown"')"
      fi
    else
      err "OpenRouter API key non configurata o invalida"
    fi
  else
    warn "jq non disponibile - verifica manuale: curl -s http://localhost:3001/debug/openrouter"
  fi
else
  err "CTIR non attivo su porta 3001"
  log "   Avvia con: npm run dev"
fi

# 4. Verifica cc-sessions
log "4. Verifica cc-sessions..."
if [[ -f ./.claude/hooks/statusline-script.sh ]]; then
  ok "Hook statusline presente"
  if [[ -x ./.claude/hooks/statusline-script.sh ]]; then
    ok "Hook statusline eseguibile"
  else
    warn "Hook statusline non eseguibile (chmod +x)"
  fi
else
  warn "Hook statusline non trovato"
  log "   Installa con: bash local-development/scripts/setup-cc-sessions.sh"
fi

# 5. Verifica MCP
log "5. Verifica MCP..."
if [[ -f ./mcp/ctir-router-mcp/dist/index.js ]]; then
  ok "Router MCP compilato"
else
  warn "Router MCP non compilato"
  log "   Compila con: npm run mcp:build"
fi

# 6. Verifica processi
log "6. Verifica processi..."
ctir_pids=$(pgrep -f "tsx src/index.ts" 2>/dev/null || true)
if [[ -n "$ctir_pids" ]]; then
  ok "Processi CTIR attivi: $ctir_pids"
else
  warn "Nessun processo CTIR attivo"
fi

# 7. Test rapido API
log "7. Test API..."
if curl -s http://localhost:3001/health >/dev/null 2>&1; then
  health=$(curl -s http://localhost:3001/health 2>/dev/null || echo '{"error":"unreachable"}')
  if echo "$health" | jq -e '.status == "ok"' >/dev/null 2>&1; then
    ok "API health check OK"
  else
    err "API health check fallito"
  fi
else
  err "API non raggiungibile"
fi

echo
echo -e "${CYAN}══════════════════════════════════════════════════════════════${NC}"
echo -e "${CYAN}Diagnostica completata. Per problemi specifici:${NC}"
echo -e "${CYAN}• Log CTIR: tail -f ctir.err.log${NC}"
echo -e "${CYAN}• Debug OpenRouter: curl -s http://localhost:3001/debug/openrouter | jq${NC}"
echo -e "${CYAN}• Riavvia CTIR: pkill -f 'tsx src/index.ts' && npm run dev${NC}"
echo -e "${CYAN}══════════════════════════════════════════════════════════════${NC}"
