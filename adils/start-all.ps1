# Smart Baking & Home Baker Hub — Start All Services

Write-Host "Starting llama-server (Qwen3-1.7B-Q4_K_M) on http://127.0.0.1:8088 ..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "F:\llama-cpp\bin\llama-server.exe -m F:\llama-cpp\models\Qwen3-1.7B-Q4_K_M.gguf --host 127.0.0.1 --port 8088 -c 2048 -t 4"

Write-Host "Starting Backend API on http://localhost:5000 ..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd F:\company\Bakers\adils\backend; `$env:MONGODB_URI='mongodb://127.0.0.1:27017/bakery_db'; `$env:JWT_SECRET='dev_jwt_secret_change_in_production'; `$env:LLM_PROVIDER='llama_cpp'; `$env:LLAMA_SERVER_URL='http://127.0.0.1:8088'; node src/server.js"

Write-Host "Starting Admin Panel ..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd F:\company\Bakers\adils\admin; npm run dev"

Write-Host "Starting Expo App on http://localhost:8081 ..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd F:\company\Bakers\adils\app; npx expo start --web --port 8081"

Write-Host "All services launched!"
