import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  upsertChunks,
  publishVersion,
  retireOldVersions,
  deleteByEntity,
  searchVectors,
} from '../src/providers/vector.provider.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TEST_LANCE_DIR = path.resolve(__dirname, '../data/lancedb_test');

function makeVec(seed) {
  const vec = new Array(384).fill(0);
  vec[seed % 384] = 1;
  return vec;
}

describe('LanceDB Local Vector Provider', () => {
  beforeAll(() => {
    process.env.LANCEDB_PATH = TEST_LANCE_DIR;
    if (fs.existsSync(TEST_LANCE_DIR)) {
      fs.rmSync(TEST_LANCE_DIR, { recursive: true, force: true });
    }
  });

  afterAll(() => {
    if (fs.existsSync(TEST_LANCE_DIR)) {
      fs.rmSync(TEST_LANCE_DIR, { recursive: true, force: true });
    }
  });

  test('Insert STAGING chunks -> not returned in PUBLISHED search -> publish -> returned', async () => {
    await upsertChunks([
      {
        chunk_id: 'r1:v1:overview',
        embedding: makeVec(1),
        entity_type: 'recipe',
        entity_id: 'r1',
        version_id: 'v1',
        status: 'STAGING',
        visibility: 'public',
        language: 'en',
        category: 'cakes',
        title: 'Chocolate Cake',
        section: 'Overview',
      },
    ]);

    const beforePub = await searchVectors(makeVec(1), { status: 'PUBLISHED' });
    expect(beforePub.length).toBe(0);

    await publishVersion('recipe', 'r1', 'v1');
    const afterPub = await searchVectors(makeVec(1), { status: 'PUBLISHED' });
    expect(afterPub.length).toBe(1);
    expect(afterPub[0].chunk_id).toBe('r1:v1:overview');
  });

  test('Duplicate upsert is idempotent (no duplicate chunks)', async () => {
    await upsertChunks([
      {
        chunk_id: 'r1:v1:overview',
        embedding: makeVec(1),
        entity_type: 'recipe',
        entity_id: 'r1',
        version_id: 'v1',
        status: 'PUBLISHED',
        visibility: 'public',
        language: 'en',
        category: 'cakes',
        title: 'Chocolate Cake',
        section: 'Overview',
      },
    ]);

    const hits = await searchVectors(makeVec(1), { status: 'PUBLISHED', limit: 10 });
    const matching = hits.filter((h) => h.chunk_id === 'r1:v1:overview');
    expect(matching.length).toBe(1);
  });

  test('Retire old version and delete entity', async () => {
    await upsertChunks([
      {
        chunk_id: 'r1:v2:overview',
        embedding: makeVec(1),
        entity_type: 'recipe',
        entity_id: 'r1',
        version_id: 'v2',
        status: 'PUBLISHED',
        visibility: 'public',
        language: 'en',
        category: 'cakes',
        title: 'Chocolate Cake v2',
        section: 'Overview',
      },
    ]);

    await retireOldVersions('recipe', 'r1', 'v2');
    const hits = await searchVectors(makeVec(1), { status: 'PUBLISHED', limit: 10 });
    expect(hits.every((h) => h.version_id === 'v2')).toBe(true);

    await deleteByEntity('recipe', 'r1');
    const afterDel = await searchVectors(makeVec(1), { status: 'PUBLISHED', limit: 10 });
    expect(afterDel.length).toBe(0);
  });
});
