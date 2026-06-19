#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

echo "Multi-Chart Viewer - Finimve"
echo "=============================="
echo

if ! command -v node &>/dev/null; then
  echo "ERRORE: Node.js non trovato. Installalo da https://nodejs.org"
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "Installazione dipendenze npm..."
  npm install
  echo
fi

echo "Aggiornamento quotazioni in corso..."
echo "(prima esecuzione: circa 60 secondi)"
echo
node fetch-quotes.js
echo

echo "Avvio server su http://localhost:3000 ..."
# Apri browser in background (funziona su Linux desktop e macOS)
if command -v xdg-open &>/dev/null; then
  sleep 1 && xdg-open http://localhost:3000 &
elif command -v open &>/dev/null; then
  sleep 1 && open http://localhost:3000 &
fi

node server.js
