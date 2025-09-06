#!/bin/bash
# Claude Code + Footer permanente (cc-sessions + CTIR) con auto‑fallback smart

set -euo pipefail

CYAN='\033[0;36m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; NC='\033[0m'
log()  { echo -e "${CYAN}ℹ️  $1${NC}"; }
ok()   { echo -e "${GREEN}✅ $1${NC}"; }
warn() { echo -e "${YELLOW}⚠️  $1${NC}"; }
err()  { echo -e "${RED}❌ $1${NC}"; }

header() {
  echo -e "${CYAN}"
  echo "╔══════════════════════════════════════════════════════════════╗"
  echo "║         🚀 Claude Code + Footer (cc-sessions + CTIR)         ║"
  echo "║        Modalità SMART: MCP‑only → auto‑fallback CTIR         ║"
  echo "╚══════════════════════════════════════════════════════════════╝"
  echo -e "${NC}"
}

ensure_tools() {
  command -v tmux >/dev/null 2>&1 || { err "tmux non trovato (brew install tmux)"; exit 1; }
  command -v claude >/dev/null 2>&1 || { err "CLI 'claude' non trovata"; exit 1; }
  command -v node >/dev/null 2>&1 || { err "Node.js non trovato"; exit 1; }
}

ensure_ctir() {
  log "Verifica CTIR..."
  if curl -s http://localhost:3001/health >/dev/null 2>&1; then ok "CTIR attivo"; return; fi
  warn "CTIR non attivo. Avvio..."
  # Esporta le variabili da .env (senza loggare) per garantire che il processo figlio le erediti
  if [[ -f ./.env ]]; then
    set +x
    set -a; source ./.env 2>/dev/null || true; set +a
  fi
  nohup npx tsx src/index.ts > ctir.out.log 2> ctir.err.log &
  sleep 5
  curl -s http://localhost:3001/health >/dev/null 2>&1 && ok "CTIR avviato su :3001" || { err "CTIR non risponde"; }
}

ensure_cc_sessions() {
  log "Verifica cc-sessions hooks..."
  local missing=0
  [[ -f ".claude/hooks/statusline-script.sh" ]] || missing=1
  [[ -x ".claude/hooks/statusline-script.sh" ]] || missing=1
  [[ -f ".claude/hooks/daic" ]] || missing=1
  if [[ $missing -eq 1 ]]; then
    warn "Hook mancanti. Installazione..."
    if [[ -f "local-development/scripts/setup-cc-sessions.sh" ]]; then
      bash local-development/scripts/setup-cc-sessions.sh || true
    else
      warn "Script setup cc-sessions non trovato; proseguo comunque"
    fi
  fi
  chmod +x .claude/hooks/statusline-script.sh 2>/dev/null || true
}

ensure_router_mcp() {
  log "Verifica router MCP (OpenRouter)..."
  # Costruisci il router (best‑effort)
  if [[ ! -f "mcp/ctir-router-mcp/dist/index.js" ]]; then
    warn "Router MCP non compilato. Install/build..."
    npm run -s mcp:install >/dev/null 2>&1 || warn "Install MCP fallito (continuo)"
    npm run -s mcp:build >/dev/null 2>&1 || warn "Build MCP fallita (continuo)"
  fi
  # Registra nella CLI di Claude
  if [[ -x "scripts/setup-claude-mcp-cli.sh" ]]; then
    bash scripts/setup-claude-mcp-cli.sh >/dev/null 2>&1 || warn "Registrazione MCP CLI parziale"
  fi
  ok "Router MCP pronto (verifica con: 'claude mcp list')"
}

ensure_statusline_wrapper() {
  log "Iniezione wrapper CTIR nello statusline cc-sessions..."
  if [[ -x "scripts/inject-ctir-statusline-wrapper.sh" ]]; then
    bash scripts/inject-ctir-statusline-wrapper.sh >/dev/null 2>&1 && ok "Wrapper CTIR attivo" || warn "Wrapper già presente o non necessario"
  else
    # Fallback minimale inline
    if [[ -f ".claude/hooks/statusline-script.sh" && ! -f ".claude/hooks/statusline-script.orig.sh" ]]; then
      mv .claude/hooks/statusline-script.sh .claude/hooks/statusline-script.orig.sh
      cat > .claude/hooks/statusline-script.sh <<'EOS'
#!/bin/bash
ORIG_SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ORIG_SCRIPT="$ORIG_SCRIPT_DIR/statusline-script.orig.sh"
read -r INPUT_JSON
ORIG_OUTPUT=$(echo "$INPUT_JSON" | bash "$ORIG_SCRIPT" 2>/dev/null || true)
LINE1=$(echo "$ORIG_OUTPUT" | sed -n '1p')
LINE2=$(echo "$ORIG_OUTPUT" | sed -n '2p')
CTIR_INDICATOR=""
if [[ -x "./scripts/claude-code-ctir-indicator.sh" ]]; then
  CTIR_INDICATOR=$(./scripts/claude-code-ctir-indicator.sh inline 2>/dev/null || true)
elif [[ -x "./scripts/ctir-cc-sessions-hook.sh" ]]; then
  CTIR_INDICATOR=$(./scripts/ctir-cc-sessions-hook.sh inline 2>/dev/null || true)
fi
[[ -z "$CTIR_INDICATOR" ]] && CTIR_INDICATOR="CTIR: Offline"
echo "$LINE1"
if [[ -n "$LINE2" ]]; then
  echo "$LINE2 | $CTIR_INDICATOR"
else
  echo "$CTIR_INDICATOR"
fi
EOS
      chmod +x .claude/hooks/statusline-script.sh
      ok "Wrapper CTIR applicato (fallback)"
    else
      warn "Wrapper non applicato (script originale non trovato?)"
    fi
  fi
}

launch_tmux() {
  local PROJECT_DIR="$PWD"

  tmux has-session -t ctir_footer 2>/dev/null && tmux kill-session -t ctir_footer 2>/dev/null || true

  # Pane superiore: smart launcher (MCP‑only con auto‑fallback su CTIR)
  tmux new-session -d -s ctir_footer bash -lc "cd '$PROJECT_DIR'; ./start-claude-smart.sh" || {
    err "Impossibile creare la sessione tmux"; exit 1; }

  # Pane inferiore: statusline cc-sessions + indicatore CTIR
  tmux split-window -v -p 20 -t ctir_footer:0 bash -lc "cd '$PROJECT_DIR'; \
    while true; do \
      clear; \
      day=\$(date '+%Y-%m-%d'); \
      tx_path='$PROJECT_DIR/.claude/transcripts/ctir-'\"\$day\"'.jsonl'; \
      ctx='{\"workspace\":{\"current_dir\":\"'$PROJECT_DIR'\"},\"model\":{\"display_name\":\"Claude Sonnet 4\"},\"session_id\":\"ctir-session\",\"transcript_path\":\"'\"\$tx_path\"'\"}'; \
      echo \"\$ctx\" | bash .claude/hooks/statusline-script.sh 2>/dev/null || echo '(statusline non disponibile)'; \
      echo; \
      ./scripts/claude-code-ctir-indicator.sh footer 2>/dev/null || echo '(CTIR footer non disponibile)'; \
      sleep 5; \
    done"

  tmux set-option -t ctir_footer mouse on 2>/dev/null || true
  tmux select-pane -t ctir_footer:0.0 2>/dev/null || tmux select-pane -U -t ctir_footer:0 2>/dev/null || true
  tmux attach -t ctir_footer
}

header
ensure_tools
ensure_ctir
ensure_cc_sessions
ensure_router_mcp
ensure_statusline_wrapper
ok "Footer cc-sessions + CTIR attivo (aggiornamento ogni 5s)"
launch_tmux
