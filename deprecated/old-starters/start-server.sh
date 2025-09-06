#!/bin/bash
# Script di avvio minimale e robusto per CTIR

set -e

PID_FILE=".ctir.pid"

# Pulisci processo precedente
if [ -f "$PID_FILE" ]; then
    echo "Termino processo precedente (PID: $(cat $PID_FILE))..."
    kill $(cat $PID_FILE) 2>/dev/null || true
    rm -f $PID_FILE
    sleep 1
fi

# Carica .env
echo "Carico .env..."
set -a
source ./.env
set +a

# Build e Start
echo "Compilo il progetto..."
npm run build

echo "Avvio il server in background..."
npm start & echo $! > $PID_FILE

# Attendi e verifica
sleep 5
if curl -s http://localhost:3001/health >/dev/null 2>&1; then
    echo "✅ Server avviato con successo. PID: $(cat $PID_FILE)"
    echo "Log del server: tail -f ctir.out.log"
else
    echo "❌ Errore avvio server. Controlla ctir.err.log"
fi