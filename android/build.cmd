@echo off
rem Builds the debug APK into android\dist\ (HomperoStudio-<version>-debug.apk) after the unit tests,
rem at below-normal priority with 3 Gradle workers. Extra arguments go to Gradle.
rem The uds folder works around "Unable to establish loopback connection" on PCs whose %TEMP% cannot hold AF_UNIX sockets.
setlocal
cd /d "%~dp0"
if not exist "%USERPROFILE%\.gradle\uds" mkdir "%USERPROFILE%\.gradle\uds"
set "JAVA_TOOL_OPTIONS=-Djdk.net.unixdomain.tmpdir=%USERPROFILE:\=/%/.gradle/uds"
start "" /belownormal /wait /b "%~dp0gradlew.bat" --max-workers=3 :app:testDebugUnitTest :app:distDebug %*
exit /b %errorlevel%
