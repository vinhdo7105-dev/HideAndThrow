@echo off
setlocal
set "PYTHON_EXE=G:\VK Tools\Python-3.10.5 x64\App\Python\python.exe"
if not exist "%PYTHON_EXE%" set "PYTHON_EXE=python"

title Hide ^& Throw - Public Internet Tunnel
echo ============================================================
echo   HIDE ^& THROW - TAO LINK CHOI ONLINE QUA INTERNET
echo ============================================================
echo.
echo [1/2] Khoi dong server cuc bo tren cong 8765 (neu chua chay)...
"%PYTHON_EXE%" -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8765/api/info', timeout=1)" >nul 2>&1
if errorlevel 1 (
  start "HideAndThrow Server" /MIN "%PYTHON_EXE%" "%~dp0online_server.py" 8765
  timeout /t 2 /nobreak >nul
)

echo [2/2] Dang mo duong dan cong khai qua localhost.run (SSH)...
echo Hay copy link https://... ben duoi va gui cho toi da 3 nguoi ban!
echo (Nhan Ctrl+C de tat chia se)
echo.
ssh -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30 -R 80:127.0.0.1:8765 nokey@localhost.run
pause
