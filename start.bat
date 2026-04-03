@echo off
title Arrow Rush Server
cd /d "%~dp0"

echo.
echo   =============================
echo     Arrow Rush - Запуск...
echo   =============================
echo.

:: Проверка node
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo   [ОШИБКА] Node.js не установлен!
    echo   Скачай: https://nodejs.org
    pause
    exit /b
)

:: Установка зависимостей если нет node_modules
if not exist "node_modules" (
    echo   Установка зависимостей...
    npm install
    echo.
)

echo   Сервер запускается на http://localhost:3000
echo   Для остановки закрой это окно
echo.

:: Открыть браузер через 2 секунды
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:3000"

:: Запуск сервера
node server.js
