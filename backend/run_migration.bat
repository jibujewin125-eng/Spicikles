@echo off
cd /d "C:\Users\USER\Desktop\ISpice\i-spice\backend"
"C:\Users\USER\Desktop\ISpice\i-spice\backend\venv\Scripts\alembic.exe" upgrade head > alembic_out.txt 2>&1
echo Exit code: %ERRORLEVEL%