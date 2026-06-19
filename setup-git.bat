@echo off
cd /d "%~dp0"

echo Inizializzazione repository git...
git init
git remote add origin https://github.com/ctxhaard/multi-chart.git

echo Aggiunta file...
git add .
git status

echo.
echo Primo commit...
git commit -m "Initial commit: Multi-Chart Viewer"

echo.
echo Push su GitHub...
git branch -M main
git push -u origin main

echo.
echo Fatto! Controlla: https://github.com/ctxhaard/multi-chart
pause
