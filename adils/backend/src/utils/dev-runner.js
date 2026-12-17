import 'dotenv/config';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, '..', '..');

const LLAMA_BIN = process.env.LLAMA_BIN || 'C:\\llama-cpp\\bin\\llama-server.exe';
const LLAMA_GGUF = process.env.LLAMA_GGUF || 'C:\\llama-cpp\\models\\Qwen3-1.7B-Q4_K_M.gguf';
const SERVER_URL = (process.env.LLAMA_SERVER_URL || 'http://127.0.0.1:8088').replace(/\/$/, '');

function parseHostPort(urlStr) {
  try {
    const u = new URL(urlStr);
    return { host: u.hostname || '127.0.0.1', port: u.port || '8088' };
  } catch {
    return { host: '127.0.0.1', port: '8088' };
  }
}

async function isLlamaRunning() {
  try {
    const res = await fetch(`${SERVER_URL}/health`, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

function prefixStream(stream, tag, target) {
  if (!stream) return;
  let buf = '';
  stream.on('data', (chunk) => {
    buf += chunk.toString();
    const lines = buf.split(/\r?\n/);
    buf = lines.pop() ?? '';
    for (const line of lines) {
      if (line.trim()) target.write(`${tag} ${line}\n`);
    }
  });
  stream.on('end', () => {
    if (buf.trim()) target.write(`${tag} ${buf}\n`);
  });
}

async function main() {
  let llamaProc = null;
  let serverProc = null;
  let shuttingDown = false;

  const cleanup = (exitCode = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    if (serverProc && !serverProc.killed) serverProc.kill();
    if (llamaProc && !llamaProc.killed) llamaProc.kill();
    process.exit(exitCode);
  };

  process.on('SIGINT', () => cleanup(0));
  process.on('SIGTERM', () => cleanup(0));

  if (await isLlamaRunning()) {
    console.log(`[dev] Local AI model already running at ${SERVER_URL}`);
  } else if (existsSync(LLAMA_BIN) && existsSync(LLAMA_GGUF)) {
    const { host, port } = parseHostPort(SERVER_URL);
    console.log(`[dev] Starting local AI model on ${host}:${port}...`);
    llamaProc = spawn(
      LLAMA_BIN,
      ['-m', LLAMA_GGUF, '--host', host, '--port', port, '-c', '4096', '-np', '1', '-t', '4'],
      { cwd: backendRoot, stdio: ['ignore', 'pipe', 'pipe'] }
    );
    prefixStream(llamaProc.stdout, '[model]', process.stdout);
    prefixStream(llamaProc.stderr, '[model]', process.stderr);
    llamaProc.on('exit', (code) => {
      if (!shuttingDown) {
        console.warn(`[dev] Local AI model stopped (code ${code ?? 0}).`);
      }
    });
  } else {
    console.warn(`[dev] Skipping local AI model: missing ${LLAMA_BIN} or ${LLAMA_GGUF}`);
  }

  console.log('[dev] Starting backend server (watch mode)...');
  serverProc = spawn(process.execPath, ['--watch', 'src/server.js'], {
    cwd: backendRoot,
    stdio: 'inherit',
  });

  serverProc.on('exit', (code) => {
    cleanup(code ?? 0);
  });
}

main().catch((err) => {
  console.error('[dev] Failed to start:', err);
  process.exit(1);
});
