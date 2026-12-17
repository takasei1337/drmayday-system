@echo off
title DrMayDay - Unit Test Runner
chcp 65001 >nul
setlocal EnableDelayedExpansion

echo ====================================================================
echo             DR. MAYDAY - UNIT TEST SUITE (BACKEND + FRONTEND)
echo ====================================================================
echo.

set BACKEND_EXIT=0
set FRONTEND_EXIT=0

echo [1/2] Dang chay Unit Test Backend (node --test)...
pushd "%~dp0backend"
call npm test
set BACKEND_EXIT=%ERRORLEVEL%
popd

echo.
echo [2/2] Dang chay Unit Test Frontend (Vitest)...
pushd "%~dp0frontend"
call npm test
set FRONTEND_EXIT=%ERRORLEVEL%
popd

echo.
echo ====================================================================
if %BACKEND_EXIT%==0 if %FRONTEND_EXIT%==0 (
    echo   KET QUA: TOAN BO UNIT TEST BACKEND ^& FRONTEND DEU PASS!
    echo ====================================================================
    pause
    exit /b 0
)

echo   KET QUA: CO TEST THAT BAI! (Backend=%BACKEND_EXIT%, Frontend=%FRONTEND_EXIT%)
echo ====================================================================
pause
exit /b 1
