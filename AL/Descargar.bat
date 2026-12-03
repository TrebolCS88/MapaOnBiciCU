@echo off
cd /d "%~dp0"
title Servidor - Descargador de Catalogo de Anime
echo ============================================
echo  Servidor local iniciado
echo ============================================
echo.
echo URL: http://localhost:8080/descargador.html
echo (No cierres esta ventana mientras descargas)
echo.

start "" "http://localhost:8080/descargador.html"

where python >nul 2>nul
if %ERRORLEVEL%==0 (
  python -m http.server 8080
  goto :eof
)

where py >nul 2>nul
if %ERRORLEVEL%==0 (
  py -m http.server 8080
  goto :eof
)

echo.
echo ERROR: No se encontro Python.
echo Descargalo desde https://www.python.org/downloads/
echo IMPORTANTE: marca "Add Python to PATH" durante la instalacion.
echo.
pause