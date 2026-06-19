@echo off
cd /d "%~dp0"

echo Multi-Chart Viewer - Finimve
echo ==============================
echo.

where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
  echo ERRORE: Node.js non trovato. Installalo da https://nodejs.org
  pause
  exit /b 1
)

if not exist "node_modules\" (
  echo Installazione dipendenze npm...
  call npm install
  if %ERRORLEVEL% NEQ 0 (
    echo ERRORE: npm install fallito.
    pause
    exit /b 1
  )
  echo.
)

echo Aggiornamento quotazioni in corso...
echo (prima esecuzione: circa 60 secondi)
echo.
node fetch-quotes.js
echo.

echo Avvio server su http://localhost:3000 ...
start "" http://localhost:3000
node server.js

pause
