# Guida CTIR — Installazione, Deployment, Utilizzo, Manutenzione

Questa guida è il riferimento operativo per sviluppatori e utenti tecnici per installare, avviare, mettere in produzione e mantenere CTIR (Claude Task Intelligence Router).

Obiettivi principali:
- Ottimizzare l’uso di Claude Code con routing intelligente dei task.
- Delegare compiti a modelli locali (Ollama) tramite server MCP dedicati.
- Gestire finestre di 5 ore con auto‑resume e persistenza dello stato.

Sezioni:
- Installazione (sviluppo)
- Deployment in produzione
- Utilizzo (sviluppo/integrazione MCP)
- Manutenzione e aggiornamenti
- Troubleshooting e FAQ

---

## 1) Prerequisiti

- Sistema operativo: macOS (Apple Silicon consigliato). Linux supportato per produzione.
- Node.js: >= 18
- Git: per clonare e gestire submodules
- Ollama: https://ollama.ai/ (in esecuzione con i modelli necessari)
- PNPM opzionale (CCR usa pnpm; lo script fa fallback a npm/yarn)
- Spazio disco: dipende dai modelli (almeno 10–20 GB consigliati per 7B)

Risorse consigliate (sviluppo su MBP 16GB):
- RAM: >= 16 GB
- CPU/GPU: Apple Silicon

---

## 2) Installazione (Ambiente di Sviluppo)

### 2.1 Clonare il repository

```bash
git clone https://github.com/fulvian/ctir.git
cd ctir
```

### 2.2 Configurare variabili d’ambiente

```bash
cp .env.example .env
# Modifica .env con editor e imposta:
# - DB_PATH (es. ./local-development/ctir.db)
# - OLLAMA_HOST (es. http://localhost:11434)
# - DEFAULT_DEBUG_MODEL, DEFAULT_GENERATION_MODEL, DEFAULT_FORMATTING_MODEL
# - CLAUDE_API_KEY (se necessario per CCR/Claude)
```

### 2.3 Dipendenze e build

```bash
npm install
npm run build
npm run db:setup
```

### 2.4 Submodules e pacchetti

```bash
npm run submodules:install
# Installa e builda i submodules (cc-sessions, claude-code-router) e il MCP interno
```

### 2.5 Modelli Ollama

```bash
# Avvia Ollama e scarica i modelli (se non presenti)
bash local-development/scripts/setup-models.sh
# Oppure manualmente:
ollama pull qwen2.5-coder:7b
```

### 2.6 Avvio in sviluppo

```bash
# Avvia CTIR (watch mode)
npm run dev

# (opzionale) Avvia MCP interno in un altro terminale
npm run mcp:install
npm run mcp:build
npm run mcp:dev

# Health-check MCP
npm run mcp:health
```

---

## 3) Deployment in Produzione

Nota: l’attuale codebase fornisce il core CTIR e un MCP interno; le integrazioni CCR/cc-sessions sono stub e vanno completate per l’uso avanzato in produzione.

### 3.1 Build dist e assets

```bash
# Su macchina di deploy (Linux/macOS)
git clone https://github.com/fulvian/ctir.git
cd ctir
npm install
npm run build
npm run db:setup

# MCP interno
npm run mcp:install
npm run mcp:build
```

### 3.2 Variabili d’ambiente (produzione)

- Copia `.env` o usa un environment file dedicato (non committare segreti).
- Imposta `NODE_ENV=production`, aggiorna `DB_PATH` per una posizione persistente (es. `/var/lib/ctir/ctir.db`).

### 3.3 Linux (systemd)

Unit file esempio per CTIR (`/etc/systemd/system/ctir.service`):

```ini
[Unit]
Description=CTIR - Claude Task Intelligence Router
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=/opt/ctir
EnvironmentFile=/etc/ctir/ctir.env
ExecStart=/usr/bin/node /opt/ctir/dist/index.js
Restart=always
RestartSec=5
User=ctir
Group=ctir
NoNewPrivileges=true
LimitNOFILE=65535

[Install]
WantedBy=multi-user.target
```

Unit file per MCP interno (`/etc/systemd/system/ctir-ollama-mcp.service`):

```ini
[Unit]
Description=CTIR Ollama MCP Server
After=network-online.target ollama.service
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=/opt/ctir
EnvironmentFile=/etc/ctir/ctir.env
ExecStart=/usr/bin/node /opt/ctir/mcp/ctir-ollama-mcp/dist/index.js
Restart=always
RestartSec=5
User=ctir
Group=ctir
NoNewPrivileges=true
LimitNOFILE=65535

[Install]
WantedBy=multi-user.target
```

Passi:

```bash
sudo adduser --system --group ctir || true
sudo mkdir -p /opt/ctir /etc/ctir /var/lib/ctir
sudo chown -R ctir:ctir /opt/ctir /var/lib/ctir
sudo cp -r . /opt/ctir
sudo cp .env /etc/ctir/ctir.env  # o crea un env file dedicato

sudo systemctl daemon-reload
sudo systemctl enable ctir.service ctir-ollama-mcp.service
sudo systemctl start ctir.service ctir-ollama-mcp.service
sudo systemctl status ctir.service
```

Assicurati che Ollama sia installato e attivo con i modelli richiesti.

### 3.4 macOS (launchd)

Plist esempio per CTIR (`~/Library/LaunchAgents/com.ctir.app.plist`):

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.ctir.app</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/local/bin/node</string>
    <string>/Users/<username>/ctir/dist/index.js</string>
  </array>
  <key>WorkingDirectory</key><string>/Users/<username>/ctir</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>NODE_ENV</key><string>production</string>
    <key>DB_PATH</key><string>/Users/<username>/ctir/local-development/ctir.db</string>
    <key>OLLAMA_HOST</key><string>http://localhost:11434</string>
  </dict>
  <key>KeepAlive</key><true/>
  <key>RunAtLoad</key><true/>
  <key>StandardOutPath</key><string>/tmp/ctir.out.log</string>
  <key>StandardErrorPath</key><string>/tmp/ctir.err.log</string>
</dict>
</plist>
```

Caricamento:

```bash
launchctl load ~/Library/LaunchAgents/com.ctir.app.plist
launchctl start com.ctir.app
launchctl list | grep ctir
```

Ripeti con un plist analogo per `mcp/ctir-ollama-mcp/dist/index.js`.

---

## 4) Utilizzo

### 4.1 Avvio consigliato (footer cc-sessions + CTIR, smart)

Requisito: `tmux` installato (macOS: `brew install tmux`).

```bash
./start-claude-footer-smart.sh
```

- Crea una sessione unica con due pane:
  - Pane superiore: Claude CLI in modalità MCP‑only con auto‑fallback su CTIR in caso di limite 5h
  - Pane inferiore: statusline cc‑sessions + indicatore CTIR aggiornati ogni 5s
- Nota: eseguire da un terminale completo (Terminal/iTerm). I terminali integrati (Cursor) spesso non forniscono pty compatibili con tmux.

### 4.2 Avvio semplice (senza footer persistente)

```bash
./start-ctir-claude.sh
```

- Avvia CTIR + Claude senza pannello footer. Il launcher imposta `ANTHROPIC_BASE_URL=http://localhost:3001` e fa `unset ANTHROPIC_API_KEY` per evitare conflitti.

### 4.3 Solo OpenRouter (nessuna chiave Anthropic)

```bash
./start-claude-ctir-only.sh
```

- Forza tutte le richieste su OpenRouter. In `.env` lascia vuota/assente `CLAUDE_API_KEY` e imposta `OPEN_ROUTER_API_KEY`.

### 4.4 Check rapidi

```bash
curl -s http://localhost:3001/health
curl -s http://localhost:3001/model-indicator | jq -r '.indicator'
./test-ctir-proxy.sh
```

### 4.5 Integrare MCP con un client

Esempio di configurazione MCP client (VS Code / Cursor):

```json
{
  "mcpServers": {
    "ctir-ollama-mcp": {
      "command": "node",
      "args": ["/path/assoluto/ctir/mcp/ctir-ollama-mcp/dist/index.js"],
      "env": {
        "OLLAMA_HOST": "http://localhost:11434",
        "DEFAULT_DEBUG_MODEL": "qwen2.5-coder:7b",
        "DEFAULT_GENERATION_MODEL": "qwen2.5-coder:7b",
        "DEFAULT_FORMATTING_MODEL": "qwen2.5-coder:7b"
      }
    }
  }
}
```

### 4.3 Forzare l'uso del Proxy CTIR con Claude Code/CLI

Se vedi ancora il messaggio di limite ("5-hour limit reached") e vuoi che le richieste passino da CTIR (che effettua il fallback su OpenRouter quando necessario), imposta l'endpoint base dell'SDK/CLI Anthropic verso il proxy locale:

```bash
# Imposta l'endpoint del proxy CTIR per l'SDK/CLI
export ANTHROPIC_BASE_URL="http://localhost:3001"
# Mantieni anche per compatibilità (alcuni client storici lo leggono)
export ANTHROPIC_API_URL="http://localhost:3001"

# Evita conflitti: non usare una API key diretta nell'ambiente della CLI
unset ANTHROPIC_API_KEY

# Avvia la CLI
claude
```

Note importanti:
- CTIR necessita comunque della chiave reale per contattare Claude quando disponibile: configura `CLAUDE_API_KEY` nel file `.env` del server CTIR (non nella shell della CLI).
- Il server CTIR rileva automaticamente i limiti di sessione e instrada su OpenRouter quando opportuno.


Una volta attivo, il client MCP elencherà gli strumenti:
- `analyze_error`
- `generate_unit_tests`
- `format_code`

### 4.6 Modalità MCP-only (nessun proxy, sessione ufficiale Claude)

Quando vuoi rimanere al 100% nel contesto ufficiale della sessione Claude Code (senza passare dal proxy CTIR) e delegare a LLM esterni come agent MCP:

- Avvia lo script: `./start-claude-mcp-only.sh` (non modifica variabili Anthropic)
- In Claude Code aggiungi due server MCP:
  - `ctir-ollama-mcp` → strumenti locali (Ollama)
  - `ctir-router-mcp` → routing su OpenRouter (imposta `OPEN_ROUTER_API_KEY` nelle env del server)
- Continua a usare cc-sessions per task, memoria e statusline; Sonnet 4 resta il modello principale della chat
- Per compiti ad alto costo/complessità, invoca uno strumento MCP e lascia che `ctir-router-mcp` scelga e chiami il modello più adatto su OpenRouter

Vantaggi:
- Nessuna necessità di chiavi Anthropic nella tua shell o proxy
- Mantieni tutte le funzionalità ufficiali di Claude Code e cc-sessions
- Puoi combinare agent locali (Ollama) e cloud (OpenRouter) come sub-agent

Strumenti disponibili aggiuntivi (router):
- `openrouter_chat(messages, model?, temperature?, max_tokens?)`
- `route_task(description, difficulty?, risk?, strategyHint?, instruction?)`

### 4.7 CCR e cc-sessions (stato)

- I moduli `src/integrations/ccr.ts` e `src/integrations/cc-sessions.ts` sono attualmente stub.
- Per instradare task reali attraverso CCR o cc-sessions è necessario completare le integrazioni.

### 4.8 Controlli iniziali e fallback

All’avvio CTIR esegue controlli e imposta il routing di conseguenza:
- Node.js >= 18 (warning se inferiore)
- Database SQLite raggiungibile (query rapida su `DB_PATH`)
- Ollama raggiungibile (`ollama.list()` con timeout)
- MCP `ctir-ollama-mcp` disponibile (health-check stdio), con ri-verifica ogni 60s
- CCR presente (submodule/`package.json`), cc-sessions presente (submodule/`package.json` o `pyproject.toml`)

Impatto sul routing:
- Se MCP è indisponibile, CTIR evita `mcp_delegate` e degrada su `claude_direct`.
- Se CCR è indisponibile, CTIR evita `ccr_local` e prova MCP (se adatto), altrimenti `claude_direct`.

I cambi stato sono loggati con INFO/WARN per facilitarne la diagnosi.

### 4.5 Prova rapida in Claude Code

1. Avvia CTIR e MCP come descritto in 4.1
2. In Claude Code/Claude Desktop, aggiungi un server MCP locale:
   - Command: `node`
   - Args: `[/percorso/assoluto/ctir/mcp/ctir-ollama-mcp/dist/index.js]`
   - Env (se non già in `.env`):
     - `OLLAMA_HOST=http://localhost:11434`
     - `DEFAULT_DEBUG_MODEL=qwen2.5-coder:7b`
     - `DEFAULT_GENERATION_MODEL=qwen2.5-coder:7b`
     - `DEFAULT_FORMATTING_MODEL=qwen2.5-coder:7b`
3. Verifica che compaiano gli strumenti MCP (`analyze_error`, `generate_unit_tests`, `format_code`).
4. Prova `analyze_error` incollando uno snippet e un errore; attesi: causa, fix minimo, test di verifica.

---

## 5) Manutenzione

### 5.1 Aggiornare dipendenze e submodules

```bash
# Dipendenze root
npm install

# Submodules e pacchetti
npm run submodules:update

# MCP interno
npm run mcp:install
npm run mcp:build
```

### 5.2 Backup database

- Il DB SQLite (predefinito: `./local-development/ctir.db`) contiene snapshot di stato lavoro.
- Effettua backup periodici del file `.db` (servizio in stop o in quiescenza).

### 5.3 Aggiornamento/gestione modelli

```bash
ollama list
ollama pull <modello>
ollama rm <modello>
```

- Tieni allineate le variabili `.env` per i modelli di default.

### 5.4 Log e osservabilità

- CTIR usa un logger semplice (`LOG_LEVEL=debug|info|warn|error`).
- In produzione, preferisci journald (systemd) o files dedicati con rotazione log.

### 5.5 Sicurezza

- Non committare `.env`. Gestisci i segreti con file protetti o secret manager.
- Isola gli utenti di servizio (`ctir`), limita permessi su directory e DB.

---

## 6) Troubleshooting

- `npm run mcp:health` fallisce
  - Verifica `OLLAMA_HOST`, che `ollama serve` sia attivo e che i modelli siano disponibili.
  - Problemi di rete o timeout: riprova, controlla firewall.

- Errori di build TypeScript
  - Verifica Node >=18, ripeti `npm install` e `npm run build`.

- PNPM warning (CCR)
  - Se necessario esegui `pnpm approve-builds` nella cartella del submodule.

- Memoria insufficiente
  - Riduci il numero di modelli attivi, utilizza modelli 7B, ottimizza `.env` per cache/unloading.

---

## 7) FAQ

- Posso usare CTIR senza Ollama?
  - Puoi avviare CTIR, ma gli strumenti MCP locali richiedono Ollama per funzionare.

- Il routing è già collegato a CCR/cc-sessions?
  - No, gli adapter sono stub. Il core di classificazione e routing è pronto, ma l’integrazione va completata.

- Posso usare CTIR su Linux?
  - Sì. Vedi sezione systemd per il deployment.

---

## 8) Riferimenti

- `src/index.ts` — avvio CTIR
- `src/core/*` — engine, classifier, router, auto‑resume
- `src/integrations/*` — integrazioni stub
- `src/scripts/setup-database.ts` — schema SQLite
- `config/default.json` — configurazione principale
- `.env.example` — variabili d’ambiente
- `mcp/ctir-ollama-mcp/*` — MCP interno
- `local-development/scripts/*` — setup ambiente, submodules, modelli
