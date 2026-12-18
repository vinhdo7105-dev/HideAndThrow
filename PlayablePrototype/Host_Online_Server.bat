@echo off
setlocal
set "PYTHON_EXE=G:\VK Tools\Python-3.10.5 x64\App\Python\python.exe"
if not exist "%PYTHON_EXE%" set "PYTHON_EXE=python"

title Hide ^& Throw - Online Server (4-Player LAN / Internet)
echo ============================================================
echo   HIDE ^& THROW - DEDICATED ONLINE SERVER (MAX 4 PLAYERS)
echo ============================================================
echo.
"%PYTHON_EXE%" "%~dp0online_server.py" 8765
pause
