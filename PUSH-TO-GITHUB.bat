@echo off
title Push Agents India Web to GitHub (arunekm148/Poster)
color 0A
echo ================================================================
echo   PUSHING TO GITHUB: https://github.com/arunekm148/Poster
echo ================================================================
echo.
cd /d "%~dp0"

echo [1/3] Adding changes...
git add .
echo.

echo [2/3] Committing changes...
git commit -m "Fix enquiry conversion to sub-agent and status tracking"
echo.

echo [3/3] Pushing to origin main...
git push origin main
echo.

echo ================================================================
echo   PUSH ATTEMPT COMPLETED!
echo ================================================================
echo.
pause
