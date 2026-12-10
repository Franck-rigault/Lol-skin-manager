@echo off
title LoL Skin Manager
cd /d "%~dp0"
if not exist node_modules (
  echo Premiere installation des dependances...
  call npm install
)
echo Demarrage de LoL Skin Manager... (ferme cette fenetre pour l'arreter)
start "" /min cmd /c "timeout /t 6 >nul & start http://localhost:5173"
call npm run dev
