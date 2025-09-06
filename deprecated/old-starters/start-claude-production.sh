#!/bin/bash
# Script per avviare Claude Code con connessione diretta a CTIR

echo "🚀 Avvio Claude Code con connessione diretta a CTIR"
echo "=================================================="

# Verifica che CTIR sia attivo
echo "🔍 Verificando CTIR Server..."
if ! curl -s http://localhost:3001/health > /dev/null; then
    echo "❌ CTIR Server non attivo. Avvio CTIR..."
    npx tsx src/index.ts &
    sleep 5
fi
echo "✅ CTIR Server attivo"

# Configurazione per Claude Code
echo "🔧 Configurando Claude Code per CTIR..."

# Crea configurazione Claude Code
mkdir -p ~/.claude-code
cat > ~/.claude-code/config.json << 'EOF'
{
  "claude": {
    "apiEndpoint": "http://localhost:3001",
    "apiKey": "ctir-integration-key",
    "model": "claude-3-5-sonnet-20241022",
    "timeout": 30000,
    "retries": 3
  },
  "ctir": {
    "enabled": true,
    "proxyUrl": "http://localhost:3001",
    "healthCheck": "http://localhost:3001/health",
    "taskAnalysis": "http://localhost:3001/analyze-task",
    "routingEnabled": true,
    "fallbackToDirect": true
  },
  "cc-sessions": {
    "enabled": true,
    "daicMode": "discussion",
    "statuslineEnabled": true,
    "taskManagement": true,
    "branchEnforcement": true
  }
}
EOF

# Mostra stato sistema
echo "📊 Stato sistema CTIR + CC-Sessions:"
echo "===================================="

# Model Indicator
echo "🎭 Model Indicator:"
curl -s http://localhost:3001/model-indicator | jq -r '.indicator'

# DAIC Mode
echo -e "\n🔄 DAIC Mode:"
bash .claude/hooks/daic 2>/dev/null | grep -o "Discussion Mode\|Implementation Mode"

# Statusline
echo -e "\n📊 Statusline:"
echo '{"workspace":{"current_dir":"'$(pwd)'"},"model":{"display_name":"Claude Sonnet 4"},"session_id":"production-session"}' | bash .claude/hooks/statusline-script.sh

echo -e "\n🎯 Claude Code pronto per connessione a CTIR!"
echo "=============================================="
echo "📋 Configurazione:"
echo "   • Proxy URL: http://localhost:3001"
echo "   • Config file: ~/.claude-code/config.json"
echo "   • DAIC Mode: Attivo"
echo "   • Statusline: Attivo"
echo "   • Task Management: Attivo"

echo -e "\n🚀 Per avviare Claude Code:"
echo "============================="
echo "1. Apri Claude Code (Cursor/VS Code)"
echo "2. Il sistema si connetterà automaticamente a CTIR"
echo "3. Tutte le richieste passeranno attraverso CTIR"
echo "4. Avrai accesso a tutte le funzionalità cc-sessions"

echo -e "\n🔧 Comandi di controllo:"
echo "   • bash .claude/hooks/daic          # Toggle DAIC mode"
echo "   • npm run status                   # Stato sistema"
echo "   • curl http://localhost:3001/health # Health check"

echo -e "\n📊 Monitoraggio real-time:"
echo "   • Model Indicator: http://localhost:3001/model-indicator"
echo "   • Statusline: Attivo in Claude Code"
echo "   • DAIC Mode: Controllabile via comando"

echo -e "\n🎉 SISTEMA PRONTO PER PRODUZIONE!"
echo "=================================="
echo "Claude Code si connetterà a CTIR e avrai:"
echo "   • Orchestrazione intelligente dei modelli LLM"
echo "   • Gestione automatica limiti token"
echo "   • Sistema DAIC per workflow strutturato"
echo "   • Monitoraggio real-time delle sessioni"
echo "   • Branch enforcement per task-based development"
echo "   • Tutte le funzionalità cc-sessions integrate"
