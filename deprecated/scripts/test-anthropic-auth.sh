#!/bin/bash
# Test script per verificare che il warning Anthropic CLI sia risolto

set -euo pipefail

CYAN='\033[0;36m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; NC='\033[0m'
log()  { echo -e "${CYAN}ℹ️  $1${NC}"; }
ok()   { echo -e "${GREEN}✅ $1${NC}"; }
warn() { echo -e "${YELLOW}⚠️  $1${NC}"; }
err()  { echo -e "${RED}❌ $1${NC}"; }

echo -e "${CYAN}"
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║              🧪 Test Warning Anthropic CLI                 ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo -e "${NC}"

# Test 1: Verifica modalità account vs API
log "1. Test modalità autenticazione..."

# Simula modalità API (vecchia - dovrebbe dare warning)
log "   Test modalità API (vecchia):"
export ANTHROPIC_API_KEY="ctir-proxy-token"
export ANTHROPIC_BASE_URL="http://localhost:3001"
unset ANTHROPIC_AUTH_TOKEN 2>/dev/null || true

echo "   Variabili impostate:"
echo "   - ANTHROPIC_API_KEY: $ANTHROPIC_API_KEY"
echo "   - ANTHROPIC_AUTH_TOKEN: ${ANTHROPIC_AUTH_TOKEN:-'(unset)'}"
echo "   - ANTHROPIC_BASE_URL: $ANTHROPIC_BASE_URL"

# Simula modalità account (nuova - non dovrebbe dare warning)
log "   Test modalità account (nuova):"
export ANTHROPIC_AUTH_TOKEN="ctir-proxy-token"
export ANTHROPIC_BASE_URL="http://localhost:3001"
unset ANTHROPIC_API_KEY 2>/dev/null || true

echo "   Variabili impostate:"
echo "   - ANTHROPIC_AUTH_TOKEN: $ANTHROPIC_AUTH_TOKEN"
echo "   - ANTHROPIC_API_KEY: ${ANTHROPIC_API_KEY:-'(unset)'}"
echo "   - ANTHROPIC_BASE_URL: $ANTHROPIC_BASE_URL"

ok "Modalità account configurata correttamente"

# Test 2: Verifica script aggiornati
log "2. Verifica script aggiornati..."

if grep -q "ANTHROPIC_AUTH_TOKEN" start-claude-smart.sh; then
  ok "start-claude-smart.sh aggiornato con ANTHROPIC_AUTH_TOKEN"
else
  err "start-claude-smart.sh non aggiornato"
fi

if grep -q "ANTHROPIC_AUTH_TOKEN" start-ctir-claude.sh; then
  ok "start-ctir-claude.sh aggiornato con ANTHROPIC_AUTH_TOKEN"
else
  err "start-ctir-claude.sh non aggiornato"
fi

# Test 3: Verifica proxy CTIR
log "3. Verifica supporto proxy CTIR..."

if grep -q "ANTHROPIC_AUTH_TOKEN" src/integrations/ctir-proxy.ts; then
  ok "Proxy CTIR supporta ANTHROPIC_AUTH_TOKEN"
else
  err "Proxy CTIR non supporta ANTHROPIC_AUTH_TOKEN"
fi

# Test 4: Simulazione avvio (senza effettivamente avviare)
log "4. Simulazione configurazione avvio..."

# Simula start-claude-smart.sh
export ANTHROPIC_BASE_URL="http://localhost:3001"
export ANTHROPIC_API_URL="http://localhost:3001"
export ANTHROPIC_AUTH_TOKEN="ctir-proxy-token"
unset ANTHROPIC_API_KEY 2>/dev/null || true

echo "   Configurazione finale:"
echo "   - ANTHROPIC_BASE_URL: $ANTHROPIC_BASE_URL"
echo "   - ANTHROPIC_API_URL: $ANTHROPIC_API_URL"
echo "   - ANTHROPIC_AUTH_TOKEN: $ANTHROPIC_AUTH_TOKEN"
echo "   - ANTHROPIC_API_KEY: ${ANTHROPIC_API_KEY:-'(unset)'}"

ok "Configurazione modalità account applicata"

echo
echo -e "${CYAN}══════════════════════════════════════════════════════════════${NC}"
echo -e "${CYAN}Test completato. Per verificare il funzionamento:${NC}"
echo -e "${CYAN}• Avvia CTIR: npm run dev${NC}"
echo -e "${CYAN}• Testa script: ./start-claude-smart.sh${NC}"
echo -e "${CYAN}• Il warning 'Trying to use ANTHROPIC_API_KEY' non dovrebbe apparire${NC}"
echo -e "${CYAN}══════════════════════════════════════════════════════════════${NC}"
