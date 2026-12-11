import {
  embedText,
  embedBatch,
  EMBEDDING_DIMENSIONS,
  EMBEDDING_MODEL_NAME,
} from '../src/providers/embedding.provider.js';

describe('Multilingual Semantic Embedding Provider', () => {
  test('Model name and dimensions are configured to 384', () => {
    expect(EMBEDDING_MODEL_NAME).toBe('Xenova/paraphrase-multilingual-MiniLM-L12-v2');
    expect(EMBEDDING_DIMENSIONS).toBe(384);
  });

  test('Generates real 384-dim embeddings for English, Urdu, and Roman Urdu', async () => {
    const start = Date.now();
    const [enVec, urVec, romanVec] = await embedBatch([
      'How to bake a chocolate sponge cake at 180C',
      'چاکلیٹ کیک کیسے بناتے ہیں؟',
      'Mujhe chocolate cake ki recipe chahiye',
    ]);
    const elapsedMs = Date.now() - start;
    expect(elapsedMs).toBeGreaterThanOrEqual(0);

    for (const vec of [enVec, urVec, romanVec]) {
      expect(Array.isArray(vec)).toBe(true);
      expect(vec.length).toBe(384);
      expect(vec.every((v) => typeof v === 'number' && Number.isFinite(v))).toBe(true);
    }

    // Semantic similarity: English chocolate cake query should be closer to Roman Urdu chocolate cake than to unrelated topic
    const unrelatedVec = await embedText('The weather in London is rainy today');
    const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
    expect(dot(enVec, romanVec)).toBeGreaterThan(dot(enVec, unrelatedVec));
  }, 60000);
});
