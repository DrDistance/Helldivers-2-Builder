@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Helldivers 2 Builder - 本地开发者模式

echo ==========================================
echo  Helldivers 2 Builder - 本地开发者模式
echo  启动后将自动打开: http://localhost:5173/#/dev
echo  关闭本窗口或按 Ctrl+C 即可停止服务
echo ==========================================
echo.

start "" /b powershell -NoProfile -WindowStyle Hidden -Command "for ($i=0; $i -lt 30; $i++) { Start-Sleep -Milliseconds 500; try { Invoke-WebRequest -UseBasicParsing -Uri 'http://localhost:5173' -TimeoutSec 1 | Out-Null; Start-Process 'http://localhost:5173/#/dev'; break } catch {} }"

call pnpm exec vite --port 5173
if errorlevel 1 (
  echo.
  echo [错误] 启动失败，请确认已安装 Node.js 与 pnpm。
  pause
)
