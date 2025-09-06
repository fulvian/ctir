#!/bin/bash
# Script per avviare Claude Code con integrazione CTIR + CC-Sessions

echo "🚀 Avvio Claude Code con integrazione CTIR + CC-Sessions..."
echo "=========================================================="

# Verifica che CTIR sia attivo
echo "🔍 Verificando CTIR Server..."
if curl -s http://localhost:3001/health > /dev/null; then
    echo "✅ CTIR Server attivo"
else
    echo "❌ CTIR Server non attivo. Avvio CTIR..."
    npx tsx src/index.ts &
    sleep 5
fi

# Verifica configurazione Claude Code
echo "🔍 Verificando configurazione Claude Code..."
if [ ! -f ~/.claude-code/config.json ]; then
    echo "📝 Creando configurazione Claude Code..."
    mkdir -p ~/.claude-code
    cp claude-code-ctir-config.json ~/.claude-code/config.json
    echo "✅ Configurazione creata"
else
    echo "✅ Configurazione Claude Code presente"
fi

# Mostra stato attuale
echo "📊 Stato attuale del sistema:"
echo "=============================="

# Model Indicator
echo "🎭 Model Indicator:"
curl -s http://localhost:3001/model-indicator | jq -r '.indicator'

# DAIC Mode
echo -e "\n🔄 DAIC Mode:"
bash .claude/hooks/daic 2>/dev/null | grep -o "Discussion Mode\|Implementation Mode"

# Statusline
echo -e "\n📊 Statusline:"
echo '{"workspace":{"current_dir":"'$(pwd)'"},"model":{"display_name":"Claude Sonnet 4"},"session_id":"ctir-session"}' | bash .claude/hooks/statusline-script.sh

echo -e "\n🎯 Sistema pronto per Claude Code!"
echo "=================================="
echo "📋 Funzionalità disponibili:"
echo "   • 🎭 Orchestratore LLM intelligente (CTIR)"
echo "   • 🔄 Sistema DAIC (Discussion/Implementation)"
echo "   • 📊 Statusline real-time"
echo "   • 🌿 Branch enforcement per task"
echo "   • 📝 Task management avanzato"
echo "   • ⚡ Hooks Python per automazione"
echo ""
echo "🔧 Comandi utili:"
echo "   • bash .claude/hooks/daic          # Toggle DAIC mode"
echo "   • npm run status                   # Stato sistema"
echo "   • curl http://localhost:3001/health # Health check"
echo ""
echo "🚀 Ora puoi avviare Claude Code!"
echo "   Il sistema CTIR è configurato per gestire automaticamente:"
echo "   • Routing intelligente dei modelli LLM"
echo "   • Gestione limiti token con OpenRouter"
echo "   • Enforcement DAIC per workflow strutturato"
echo "   • Monitoraggio real-time delle sessioni"
