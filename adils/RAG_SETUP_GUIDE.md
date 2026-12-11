# Smart Baking & Home Baker Hub — Complete RAG Setup Guide (Second PC)

This guide explains how to set up and run the complete **RAG Chatbot** (Node.js + Express + MongoDB + LanceDB + MiniLM + `llama.cpp` Qwen3-1.7B + Admin Panel + Expo App) on a new Windows PC.

---

## 1. Prerequisites
1. **Node.js** (v20+ or v24+)
2. **Git**
3. **MongoDB Community Edition** (running locally on `127.0.0.1:27017`) + **MongoDB Compass** (optional)
4. **At least 5 GB free disk space** (for `node_modules`, `llama.cpp`, `Qwen3-1.7B-Q4_K_M.gguf`, and MiniLM embeddings)

---

## 2. Clone the Repository
```powershell
git clone https://github.com/MuhammadAdil2003/Bakers.git
cd Bakers\adils
```

---

## 3. Install Dependencies (Backend, Admin, App)
```powershell
cd backend
npm install

cd ..\admin
npm install

cd ..\app
npm install
```
> **Note:** On first run, `@huggingface/transformers` will automatically download and cache the `Xenova/paraphrase-multilingual-MiniLM-L12-v2` (384-dim) embedding model.

---

## 4. Download `llama.cpp` + `Qwen3-1.7B-Q4_K_M.gguf`
Create `F:\llama-cpp\models` (or any folder outside the repo):

```powershell
New-Item -ItemType Directory -Force -Path "F:\llama-cpp\models" | Out-Null

# 1. Download official llama.cpp Windows CPU binary
$rel = Invoke-RestMethod -Uri "https://api.github.com/repos/ggml-org/llama.cpp/releases?per_page=5" | Where-Object { $_.assets | Where-Object { $_.name -match "win.*cpu.*x64\.zip$" } } | Select-Object -First 1
$asset = $rel.assets | Where-Object { $_.name -match "win.*cpu.*x64\.zip$" } | Select-Object -First 1
Invoke-WebRequest -Uri $asset.browser_download_url -OutFile "F:\llama-cpp\llama-cpu.zip"
Expand-Archive -Path "F:\llama-cpp\llama-cpu.zip" -DestinationPath "F:\llama-cpp\bin" -Force
Remove-Item "F:\llama-cpp\llama-cpu.zip" -Force

# 2. Download Qwen3-1.7B-Q4_K_M.gguf (~1.22 GB)
curl.exe -C - -L --fail -o "F:\llama-cpp\models\Qwen3-1.7B-Q4_K_M.gguf" "https://huggingface.co/ggml-org/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q4_K_M.gguf"
```

---

## 5. Create Admin & Normal Users in MongoDB
Make sure MongoDB is running on `127.0.0.1:27017`, then run:

```powershell
cd F:\company\Bakers\adils\backend
node -e "import mongoose from 'mongoose'; import { User } from './src/modules/users/user.model.js'; await mongoose.connect('mongodb://127.0.0.1:27017/bakery_db'); const upsert = async (email, name, password, role) => { let u = await User.findOne({ email }); if (!u) { await User.create({ name, email, password, role }); console.log('Created', role, email); } }; await upsert('admin@bakery.com', 'Admin Baker', 'Admin@1234', 'admin'); await upsert('user@bakery.com', 'Home Baker', 'User@1234', 'user'); await mongoose.disconnect();"
```

Default logins:
- **Admin Panel**: `admin@bakery.com` / `Admin@1234`
- **App**: `user@bakery.com` / `User@1234`

---

## 6. Start Everything
Run the included startup script from `adils\`:

```powershell
.\start-all.ps1
```

Or start each service manually:
1. **Local AI (`llama-server`)**:
   ```powershell
   F:\llama-cpp\bin\llama-server.exe -m F:\llama-cpp\models\Qwen3-1.7B-Q4_K_M.gguf --host 127.0.0.1 --port 8088 -c 4096 -np 1 -t 4
   ```
2. **Backend API (`http://localhost:5000`)**:
   ```powershell
   cd backend
   $env:MONGODB_URI="mongodb://127.0.0.1:27017/bakery_db"
   $env:JWT_SECRET="dev_jwt_secret_change_in_production"
   $env:LLM_PROVIDER="llama_cpp"
   $env:LLAMA_SERVER_URL="http://127.0.0.1:8088"
   node src/server.js
   ```
3. **Admin Panel**:
   ```powershell
   cd admin
   npm run dev
   ```
4. **Expo App (`http://localhost:8081`)**:
   ```powershell
   cd app
   npx expo start --web --port 8081
   ```
