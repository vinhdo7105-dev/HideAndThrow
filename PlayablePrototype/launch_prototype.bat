@echo off
setlocal
set "PYTHON_EXE=G:\VK Tools\Python-3.10.5 x64\App\Python\python.exe"
if not exist "%PYTHON_EXE%" set "PYTHON_EXE=python"

echo Starting Hide ^& Throw 3D Prototype on http://127.0.0.1:8765 ...
start "" "http://127.0.0.1:8765"
"%PYTHON_EXE%" "%~dp0server.py" 8765
pause
