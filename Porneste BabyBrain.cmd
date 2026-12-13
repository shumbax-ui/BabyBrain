@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Instaleaza Node.js 24 sau mai nou. & pause & exit /b 1)
node -e "fetch('http://127.0.0.1:4290/state').then(r=>r.json()).then(d=>process.exit(d.s.settings?0:1)).catch(()=>process.exit(1))"
if not errorlevel 1 (
 start "" http://127.0.0.1:4290
 exit /b
)
if not exist node_modules\cheerio call npm.cmd ci --no-fund --no-audit
if errorlevel 1 if not exist node_modules\cheerio (pause & exit /b 1)
if not exist data mkdir data
if not exist outbox mkdir outbox
start "" http://127.0.0.1:4290
call npm.cmd start
pause