@echo off
REM ═══════════════════════════════════════════════════════════════
REM  BioLens Windows Setup Script
REM  Run as: setup.bat
REM  Build:  setup.bat --build
REM ═══════════════════════════════════════════════════════════════

echo [BioLens] Installing Node dependencies...
call npm install
if errorlevel 1 goto error

echo [BioLens] Installing frontend...
cd frontend
call npm install
if errorlevel 1 goto error
cd ..

echo [BioLens] Setting up Python environment...
python -m venv backend\.venv
call backend\.venv\Scripts\activate.bat

echo [BioLens] Installing Python packages...
pip install --upgrade pip -q
pip install -r backend\requirements.txt -q
call deactivate

if "%1"=="--build" (
    echo [BioLens] Building frontend...
    cd frontend
    call npm run build
    cd ..

    echo [BioLens] Packaging Electron app...
    call npm run build:electron
    echo [BioLens] Build complete! Check dist-electron\
)

echo.
echo ========================================
echo   BioLens setup complete!
echo   Run: npm run dev
echo ========================================
goto end

:error
echo [ERROR] Setup failed. Check output above.
exit /b 1

:end
