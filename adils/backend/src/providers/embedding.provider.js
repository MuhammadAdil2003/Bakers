import { pipeline } from '@huggingface/transformers';

export const EMBEDDING_MODEL_NAME =
  process.env.EMBEDDING_MODEL || 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';
export const EMBEDDING_DIMENSIONS = Number(process.env.EMBEDDING_DIMENSIONS || 384);

let extractorPromise = null;

async function getExtractor() {
  if (!extractorPromise) {
    extractorPromise = pipeline('feature-extraction', EMBEDDING_MODEL_NAME, {
      dtype: 'q8',
    }).catch((err) => {
      // Do not cache a failed load (e.g. an interrupted model download): the next call retries.
      extractorPromise = null;
      throw err;
    });
  }
  return extractorPromise;
}

/**
 * Normalizes text while preserving Urdu script, Roman Urdu, numbers, units, and punctuation.
 */
export function normalizeForEmbedding(text = '') {
  return String(text)
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function embedText(text) {
  const clean = normalizeForEmbedding(text);
  if (process.env.EMBEDDING_API_URL) {
    const res = await fetch(process.env.EMBEDDING_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(process.env.EMBEDDING_API_KEY
          ? { Authorization: `Bearer ${process.env.EMBEDDING_API_KEY}` }
          : {}),
      },
      body: JSON.stringify({ model: EMBEDDING_MODEL_NAME, input: clean }),
    });
    if (!res.ok) {
      throw new Error(`Embedding API error: ${res.status}`);
    }
    const data = await res.json();
    return data.data?.[0]?.embedding || data.embedding;
  }

  const extractor = await getExtractor();
  const output = await extractor(clean, { pooling: 'mean', normalize: true });
  return Array.from(output.data);
}

export async function embedBatch(texts) {
  const results = [];
  for (const t of texts) {
    results.push(await embedText(t));
  }
  return results;
}
