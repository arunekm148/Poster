@echo off
title Push Agents India Web to GitHub (arunekm148/Poster)
cd /d "%~dp0"

echo [1/3] Adding changes...
git add .

echo [2/3] Committing changes...
git commit -m "Fix enquiry conversion to sub-agent and status tracking"

echo [3/3] Pushing to origin main...
git push origin main

echo PUSH PROCESS FINISHED
