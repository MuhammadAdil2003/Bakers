import * as lancedb from '@lancedb/lancedb';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_LANCEDB_PATH = path.resolve(__dirname, '../../data/lancedb');
const TABLE_NAME = process.env.LANCEDB_TABLE || 'knowledge_chunks';

let dbPromise = null;
let currentDbPath = null;

export function getLanceDbPath() {
  return process.env.LANCEDB_PATH || DEFAULT_LANCEDB_PATH;
}

async function getDb() {
  const dbPath = getLanceDbPath();
  if (!dbPromise || currentDbPath !== dbPath) {
    fs.mkdirSync(dbPath, { recursive: true });
    currentDbPath = dbPath;
    dbPromise = lancedb.connect(dbPath);
  }
  return dbPromise;
}

async function getTableIfExists() {
  const db = await getDb();
  const names = await db.tableNames();
  if (!names.includes(TABLE_NAME)) return null;
  return db.openTable(TABLE_NAME);
}

/**
 * Upsert chunks idempotently into LanceDB by chunk_id.
 */
export async function upsertChunks(chunks) {
  if (!chunks || chunks.length === 0) return;
  const db = await getDb();
  const rows = chunks.map((c) => ({
    chunk_id: String(c.chunk_id),
    vector: Array.from(c.embedding),
    entity_type: String(c.entity_type),
    entity_id: String(c.entity_id),
    version_id: String(c.version_id),
    status: String(c.status || 'STAGING'),
    visibility: String(c.visibility || 'public'),
    language: String(c.language || 'en'),
    category: String(c.category || ''),
    title: String(c.title || ''),
    section: String(c.section || ''),
  }));

  const names = await db.tableNames();
  if (!names.includes(TABLE_NAME)) {
    await db.createTable(TABLE_NAME, rows);
    return;
  }

  const table = await db.openTable(TABLE_NAME);
  // Delete existing rows with same chunk_id to keep upsert idempotent
  const ids = rows.map((r) => `'${r.chunk_id.replace(/'/g, "''")}'`).join(', ');
  await table.delete(`chunk_id IN (${ids})`);
  await table.add(rows);
}

/**
 * Mark chunks for a specific version as PUBLISHED in LanceDB.
 */
export async function publishVersion(entityType, entityId, versionId) {
  const table = await getTableIfExists();
  if (!table) return;
  await table.update({
    where: `entity_type = '${entityType}' AND entity_id = '${String(entityId)}' AND version_id = '${String(versionId)}'`,
    values: { status: 'PUBLISHED' },
  });
}

/**
 * Retire older versions of an entity in LanceDB.
 */
export async function retireOldVersions(entityType, entityId, activeVersionId) {
  const table = await getTableIfExists();
  if (!table) return;
  await table.update({
    where: `entity_type = '${entityType}' AND entity_id = '${String(entityId)}' AND version_id != '${String(activeVersionId)}' AND status = 'PUBLISHED'`,
    values: { status: 'RETIRED' },
  });
}

/**
 * Physically delete all vectors for an entity in LanceDB.
 */
export async function deleteByEntity(entityType, entityId) {
  const table = await getTableIfExists();
  if (!table) return;
  await table.delete(`entity_type = '${entityType}' AND entity_id = '${String(entityId)}'`);
}

/**
 * Delete vectors of an entity version whose chunk_id is no longer produced by the chunker
 * (e.g. after re-indexing a document with a different chunk layout).
 */
export async function deleteStaleChunks(entityType, entityId, versionId, keepChunkIds) {
  const table = await getTableIfExists();
  if (!table) return;
  const base = `entity_type = '${entityType}' AND entity_id = '${String(entityId)}' AND version_id = '${String(versionId)}'`;
  if (!keepChunkIds || keepChunkIds.length === 0) {
    await table.delete(base);
    return;
  }
  const ids = keepChunkIds.map((id) => `'${String(id).replace(/'/g, "''")}'`).join(', ');
  await table.delete(`${base} AND chunk_id NOT IN (${ids})`);
}

/**
 * Semantic vector search over LanceDB with metadata filtering.
 */
export async function searchVectors(queryVec, { limit = 20, status = 'PUBLISHED', visibility = 'public', language = null } = {}) {
  const table = await getTableIfExists();
  if (!table) return [];

  const quote = (v) => `'${String(v).replace(/'/g, "''")}'`;
  const visibilityClause = Array.isArray(visibility)
    ? `visibility IN (${visibility.map(quote).join(', ')})`
    : `visibility = ${quote(visibility)}`;
  const clauses = [`status = ${quote(status)}`, visibilityClause];
  if (language) clauses.push(`language = '${language}'`);
  const whereClause = clauses.join(' AND ');

  const results = await table
    .vectorSearch(Array.from(queryVec))
    .where(whereClause)
    .limit(limit)
    .toArray();

  return results.map((r) => ({
    chunk_id: r.chunk_id,
    entity_type: r.entity_type,
    entity_id: r.entity_id,
    version_id: r.version_id,
    status: r.status,
    visibility: r.visibility,
    language: r.language,
    category: r.category,
    title: r.title,
    section: r.section,
    vectorScore: r._distance != null ? 1 / (1 + r._distance) : 0,
  }));
}
