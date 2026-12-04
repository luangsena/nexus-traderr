@echo off
chcp 65001 >nul
title NEXUS TRADER - Localhost

cd /d "%~dp0"

echo.
echo ==========================================
echo   NEXUS TRADER - Localhost
echo ==========================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERRO] Node.js nao foi encontrado no sistema.
  echo Instale o Node.js em https://nodejs.org e tente novamente.
  echo.
  pause
  exit /b 1
)

if not exist "node_modules\" (
  echo [1/2] Instalando dependencias...
  call npm install
  if errorlevel 1 (
    echo.
    echo [ERRO] Falha ao instalar dependencias.
    pause
    exit /b 1
  )
) else (
  echo [1/2] Dependencias ja instaladas.
)

echo [2/2] Iniciando servidor local...
echo.
echo O site sera aberto em: http://127.0.0.1:5173
echo Para encerrar, pressione Ctrl+C nesta janela.
echo.

call npm run dev -- --host 127.0.0.1 --port 5173 --open

if errorlevel 1 (
  echo.
  echo [ERRO] O servidor nao iniciou corretamente.
  pause
  exit /b 1
)
