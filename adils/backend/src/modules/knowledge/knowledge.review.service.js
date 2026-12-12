/**
 * Review lifecycle for baking-knowledge articles and tutorial links:
 *   DRAFT -> PENDING_REVIEW -> APPROVED -> PUBLISHED (indexed)   |  REJECTED  |  ARCHIVED (de-indexed)
 * Mirrors the recipe lifecycle in knowledge.service.js. Nothing is indexed before publish.
 */
import { BakingKnowledge, TutorialLink, KnowledgeChunk, KbJob, KbAuditLog } from './knowledge.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { processIngestionJob } from '../../workers/knowledge-ingestion.worker.js';

const KINDS = {
  article: { model: BakingKnowledge, entityType: 'baking_knowledge', editable: ['title', 'content', 'content_type', 'language', 'tags', 'source_page_or_section'] },
  tutorial: { model: TutorialLink, entityType: 'tutorial', editable: ['title', 'description', 'language', 'category', 'exact_url', 'provider', 'duration', 'steps', 'access_level'] },
};

function kindOf(kind) {
  const k = KINDS[kind];
  if (!k) throw new ApiError(400, `Unknown content kind: ${kind}`);
  return k;
}

async function load(kind, id) {
  const { model } = kindOf(kind);
  const doc = await model.findById(id);
  if (!doc) throw new ApiError(404, `${kind} not found`);
  return doc;
}

async function audit(actorId, action, entityType, entityId, requestId, reason) {
  await KbAuditLog.create({ actor_uid: actorId, action, entity_type: entityType, entity_id: entityId, version_id: entityId, reason, request_id: requestId });
}

function requireStatus(doc, allowed, action) {
  if (!allowed.includes(doc.status)) {
    throw new ApiError(409, `Cannot ${action} while status is ${doc.status}`);
  }
}

export async function listContent(kind, { status, source_id, q, page = 1, limit = 20 } = {}) {
  const { model } = kindOf(kind);
  const filter = {};
  if (status) filter.status = { $in: String(status).split(',') };
  if (source_id) filter.source_id = source_id;
  if (q) filter.title = new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 100), 'i');
  const lim = Math.min(100, Math.max(1, Number(limit) || 20));
  const skip = (Math.max(1, Number(page) || 1) - 1) * lim;
  const [items, total] = await Promise.all([
    model.find(filter).select(kind === 'article' ? '-content' : '').sort({ updatedAt: -1 }).skip(skip).limit(lim).lean(),
    model.countDocuments(filter),
  ]);
  return { items, total, page: Number(page) || 1, limit: lim };
}

export async function getContent(kind, id) {
  return (await load(kind, id)).toObject();
}

export async function updateDraft(kind, id, data, actorId, requestId) {
  const { editable, entityType } = kindOf(kind);
  const doc = await load(kind, id);
  requireStatus(doc, ['DRAFT', 'REJECTED', 'PENDING_REVIEW'], 'edit');
  for (const field of editable) if (data[field] !== undefined) doc[field] = data[field];
  doc.status = 'DRAFT';
  await doc.save();
  await audit(actorId, 'UPDATE_DRAFT', entityType, doc._id, requestId);
  return doc;
}

export async function submit(kind, id, actorId, requestId) {
  const { entityType } = kindOf(kind);
  const doc = await load(kind, id);
  requireStatus(doc, ['DRAFT', 'REJECTED'], 'submit');
  doc.status = 'PENDING_REVIEW';
  await doc.save();
  await audit(actorId, 'SUBMIT_REVIEW', entityType, doc._id, requestId);
  return doc;
}

export async function approve(kind, id, actorId, requestId) {
  const { entityType } = kindOf(kind);
  const doc = await load(kind, id);
  requireStatus(doc, ['DRAFT', 'PENDING_REVIEW'], 'approve');
  doc.status = 'APPROVED';
  if (kind === 'article') {
    doc.approved_by = actorId;
    doc.approved_at = new Date();
  }
  await doc.save();
  await audit(actorId, 'APPROVE', entityType, doc._id, requestId);
  return doc;
}

export async function reject(kind, id, reason, actorId, requestId) {
  const { entityType } = kindOf(kind);
  const doc = await load(kind, id);
  requireStatus(doc, ['DRAFT', 'PENDING_REVIEW', 'APPROVED'], 'reject');
  doc.status = 'REJECTED';
  await doc.save();
  await audit(actorId, 'REJECT', entityType, doc._id, requestId, reason);
  return doc;
}

/** Publishing indexes the record into MongoDB chunks + LanceDB and makes it retrievable. */
export async function publish(kind, id, actorId, requestId) {
  const { entityType } = kindOf(kind);
  const doc = await load(kind, id);
  requireStatus(doc, ['APPROVED', 'INDEX_FAILED', 'PUBLISHED'], 'publish (approve it first)');
  const job = await KbJob.create({
    entity_type: entityType,
    entity_id: doc._id,
    version_id: doc._id,
    operation: 'INDEX',
    status: 'PENDING',
    idempotency_key: `${entityType}:${doc._id}:INDEX:${Date.now()}`,
  });
  const workerResult = await processIngestionJob(job);
  if (!workerResult.ok) {
    doc.status = 'INDEX_FAILED';
    await doc.save();
  }
  await audit(actorId, 'PUBLISH', entityType, doc._id, requestId);
  return { item: await kindOf(kind).model.findById(doc._id).lean(), job, workerResult };
}

/** Archiving removes the record from retrieval immediately, then deletes its chunks and vectors. */
export async function archive(kind, id, actorId, requestId) {
  const { entityType } = kindOf(kind);
  const doc = await load(kind, id);
  doc.status = 'ARCHIVED';
  await doc.save();
  await KnowledgeChunk.updateMany({ entity_type: entityType, entity_id: doc._id }, { $set: { status: 'RETIRED' } });
  const job = await KbJob.create({
    entity_type: entityType,
    entity_id: doc._id,
    version_id: doc._id,
    operation: 'DELETE_CHUNKS',
    status: 'PENDING',
    idempotency_key: `${entityType}:${doc._id}:DELETE:${Date.now()}`,
  });
  await processIngestionJob(job);
  await audit(actorId, 'ARCHIVE', entityType, doc._id, requestId);
  return doc;
}
