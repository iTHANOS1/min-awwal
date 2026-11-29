@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo جاري تشغيل منصة من أول على http://localhost:5179 ...
start "" "http://localhost:5179/"
npm run dev -- --port 5179
pause
