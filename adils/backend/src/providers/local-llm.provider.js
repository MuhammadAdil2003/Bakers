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

export async function generateWithLocalLlama({
  userMessage,
  language,
  evidenceChunks,
  allowedTutorials = [],
  calculatorResult = null,
}) {
  const baseUrl = (process.env.LLAMA_SERVER_URL || DEFAULT_URL).replace(/\/$/, '');
  const model = process.env.LLAMA_MODEL || 'qwen3-1.7b-instruct-q4_k_m';
  const temperature = Number(process.env.LLAMA_TEMPERATURE ?? 0.1);
  const maxTokens = Number(process.env.LLAMA_MAX_TOKENS || 512);
  const timeoutMs = Number(process.env.LLAMA_TIMEOUT_MS || 90000);

  const evidenceText = evidenceChunks
    .map((c) => `[Source: ${c.entity_id} | ${c.title} - ${c.section}]\n${String(c.text || '').slice(0, 1500)}`)
    .join('\n\n')
    .slice(0, 3500);

  const calcText = calculatorResult
    ? `\n[Deterministic Calculator Result]\n${JSON.stringify(calculatorResult)}`
    : '';

  const systemInstruction =
    `Answer the baking question in ${language} using ONLY the provided Evidence. ` +
    `Preserve exact quantities, units, temperatures, and steps. ` +
    `If the evidence does not contain the answer, reply exactly: "Sorry, I do not have this information yet." /no_think`;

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
          { role: 'system', content: systemInstruction },
          {
            role: 'user',
            content: `Evidence:\n${evidenceText}${calcText}\n\nQuestion: ${userMessage}`,
          },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`llama-server HTTP ${res.status}`);
    }

    const data = await res.json();
    const msg = data.choices?.[0]?.message;
    const content = (msg?.content || msg?.reasoning_content || '').trim();
    if (!content) {
      throw new Error('Empty response from llama-server');
    }

    const citations = [];
    const seen = new Set();
    for (const c of evidenceChunks) {
      const sid = String(c.entity_id);
      if (seen.has(sid)) continue;
      seen.add(sid);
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
