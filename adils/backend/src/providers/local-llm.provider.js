/**
 * Local LLM Provider for llama.cpp (llama-server OpenAI-compatible HTTP API).
 * Designed for CPU-only Windows (Qwen3-1.7B-Instruct Q4_K_M GGUF).
 * Replaceable: swap this module or set LLM_PROVIDER=extractive without touching retrieval.
 */

const DEFAULT_URL = 'http://127.0.0.1:8080';
const MAX_CONCURRENCY = Math.max(1, Number(process.env.LLAMA_MAX_CONCURRENCY || 1));

let activeCount = 0;
const waitQueue = [];

async function acquireSlot() {
  if (activeCount < MAX_CONCURRENCY) {
    activeCount++;
    return;
  }
  await new Promise((resolve) => waitQueue.push(resolve));
  activeCount++;
}

function releaseSlot() {
  activeCount = Math.max(0, activeCount - 1);
  if (waitQueue.length > 0) {
    const next = waitQueue.shift();
    next();
  }
}

export function getConcurrencyState() {
  return { activeCount, queued: waitQueue.length, maxConcurrency: MAX_CONCURRENCY };
}

function cleanEvidenceText(chunk) {
  let body = String(chunk.text || '');
  if (chunk.entity_type === 'baking_knowledge') {
    const firstNl = body.indexOf('\n');
    if (firstNl !== -1) {
      const heading = chunk.metadata?.heading ? `${chunk.metadata.heading}\n` : '';
      body = heading + body.slice(firstNl + 1);
    }
  }
  return body.trim();
}

export async function generateWithLocalLlama({
  userMessage,
  language,
  evidenceChunks,
  allowedTutorials = [],
  calculatorResult = null,
}) {
  const baseUrl = (process.env.LLAMA_SERVER_URL || DEFAULT_URL).replace(/\/$/, '');
  const model = process.env.LLAMA_MODEL || 'qwen3-1.7b-instruct-q4_k_m';
  const temperature = Number(process.env.LLAMA_TEMPERATURE ?? 0);
  const maxTokens = Number(process.env.LLAMA_MAX_TOKENS || 512);
  const timeoutMs = Number(process.env.LLAMA_TIMEOUT_MS || 90000);

  // Evidence budget: sized for a 4096-token context (≈3.5 chars/token) leaving room for the
  // question and a LLAMA_MAX_TOKENS answer. Chunks arrive best-first, so whole chunks are
  // kept in rank order and lower-ranked ones are dropped rather than cut mid-recipe.
  const perChunkChars = Number(process.env.LLAMA_EVIDENCE_CHUNK_CHARS || 2600);
  const totalChars = Number(process.env.LLAMA_EVIDENCE_TOTAL_CHARS || 6500);
  const blocks = [];
  const usedChunks = [];
  let used = 0;
  for (const c of evidenceChunks) {
    const block = cleanEvidenceText(c).slice(0, perChunkChars);
    if (used + block.length > totalChars) {
      if (blocks.length === 0) {
        blocks.push(block.slice(0, totalChars));
        usedChunks.push(c);
        used = totalChars;
      }
      // A long block that does not fit is skipped; shorter ones after it (live prices) may still fit.
      continue;
    }
    blocks.push(block);
    usedChunks.push(c);
    used += block.length + 2;
  }
  const evidenceText = blocks.join('\n\n');

  const calcText = calculatorResult
    ? `\n[Deterministic Calculator Result]\n${JSON.stringify(calculatorResult)}`
    : '';

  // Grounded generation from context without leaking book/page/source metadata.
  // "/no_think" switches off Qwen3's thinking mode.
  await acquireSlot();
  const startMs = Date.now();
  try {
    const res = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: 'POST',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        temperature,
        max_tokens: maxTokens,
        messages: [
          {
            role: 'system',
            content:
              'You are Smart Baking AI, a helpful baking and BakeHouse assistant. Answer directly, clearly, and naturally using only the facts in the context. Never mention sources, books, page numbers, documents, or phrases like "based on the information provided", "from the same book", or "according to the context".',
          },
          {
            role: 'user',
            content: `Context:\n${evidenceText}${calcText}\n\nQuestion: ${userMessage} /no_think`,
          },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`llama-server HTTP ${res.status}`);
    }

    const data = await res.json();
    const msg = data.choices?.[0]?.message;
    // Qwen3 may emit an (empty) <think> block even with /no_think; never show it to users.
    const content = String(msg?.content || '')
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .replace(/^[\s\S]*<\/think>/i, '')
      .trim();
    if (!content) {
      throw new Error('Empty response from llama-server');
    }

    // Cite each section the model was shown (a book contributes one citation per recipe/section).
    const citations = [];
    const seen = new Set();
    for (const c of usedChunks) {
      const sid = String(c.entity_id);
      const key = `${sid}|${c.title}`;
      if (seen.has(key)) continue;
      seen.add(key);
      citations.push({
        source_id: sid,
        version_id: String(c.version_id),
        title: c.title,
        section: c.section,
      });
    }

    return {
      status: 'answered',
      language,
      answer_markdown: content,
      citations,
      tutorial_links: allowedTutorials.map((t) => ({
        tutorial_id: String(t._id),
        title: t.title,
        url: t.exact_url,
      })),
      model,
      latency_ms: Date.now() - startMs,
      usage: data.usage || { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
    };
  } finally {
    releaseSlot();
  }
}
