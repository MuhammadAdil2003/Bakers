import { asyncHandler } from '../../utils/asyncHandler.js';
import { ApiResponse } from '../../utils/ApiResponse.js';
import { ApiError } from '../../utils/ApiError.js';
import * as kbService from './knowledge.service.js';
import {
  createRecipeSchema,
  updateRecipeDraftSchema,
  rejectRecipeSchema,
  rollbackRecipeSchema,
  createTutorialSchema,
  createBakingKnowledgeSchema,
} from './knowledge.validation.js';
import { TutorialLink, BakingKnowledge, KnowledgeSource, KbJob, KbAuditLog } from './knowledge.model.js';
import { processIngestionJob } from '../../workers/knowledge-ingestion.worker.js';
import { ingestPdfKnowledge, ingestPdfForReview } from './knowledge.pdf.js';
import * as reviewService from './knowledge.review.service.js';
import * as importService from './knowledge.import.service.js';
import Joi from 'joi';

function validate(schema, body) {
  const { error, value } = schema.validate(body, { abortEarly: false, stripUnknown: true });
  if (error) {
    throw new ApiError(400, error.details.map((d) => d.message).join('; '));
  }
  return value;
}

export const createRecipe = asyncHandler(async (req, res) => {
  const data = validate(createRecipeSchema, req.body);
  const result = await kbService.createRecipeDraft(data, req.user._id, req.id);
  res.status(201).json(new ApiResponse(201, result, 'Recipe draft created'));
});

export const listRecipes = asyncHandler(async (req, res) => {
  const result = await kbService.listRecipes(req.query);
  res.status(200).json(new ApiResponse(200, result, 'Recipes fetched'));
});

export const getRecipe = asyncHandler(async (req, res) => {
  const result = await kbService.getRecipeWithVersions(req.params.id);
  res.status(200).json(new ApiResponse(200, result, 'Recipe fetched'));
});

export const updateRecipeDraft = asyncHandler(async (req, res) => {
  const data = validate(updateRecipeDraftSchema, req.body);
  const result = await kbService.updateRecipeDraft(req.params.id, data, req.user._id, req.id);
  res.status(200).json(new ApiResponse(200, result, 'Recipe draft updated'));
});

export const submitRecipe = asyncHandler(async (req, res) => {
  const version = await kbService.submitRecipeForReview(req.params.id, req.user._id, req.id);
  res.status(200).json(new ApiResponse(200, version, 'Recipe submitted for review'));
});

export const approveRecipe = asyncHandler(async (req, res) => {
  const result = await kbService.approveRecipeVersion(req.params.id, req.user._id, req.id);
  res.status(200).json(new ApiResponse(200, result, 'Recipe approved and queued for indexing'));
});

export const rejectRecipe = asyncHandler(async (req, res) => {
  const { reason } = validate(rejectRecipeSchema, req.body);
  const version = await kbService.rejectRecipeVersion(req.params.id, reason, req.user._id, req.id);
  res.status(200).json(new ApiResponse(200, version, 'Recipe rejected'));
});

export const publishRecipe = asyncHandler(async (req, res) => {
  const result = await kbService.publishRecipeVersion(req.params.id, req.user._id, req.id);
  res.status(200).json(new ApiResponse(200, result, 'Recipe publish processed'));
});

export const archiveRecipe = asyncHandler(async (req, res) => {
  const result = await kbService.archiveRecipe(req.params.id, req.user._id, req.id);
  res.status(200).json(new ApiResponse(200, result, 'Recipe archived'));
});

export const rollbackRecipe = asyncHandler(async (req, res) => {
  const { version_id, reason } = validate(rollbackRecipeSchema, req.body);
  const result = await kbService.rollbackRecipe(req.params.id, version_id, reason, req.user._id, req.id);
  res.status(200).json(new ApiResponse(200, result, 'Recipe rolled back'));
});

export const createAndPublishTutorial = asyncHandler(async (req, res) => {
  const data = validate(createTutorialSchema, req.body);
  const tut = await TutorialLink.create({ ...data, status: 'APPROVED' });
  const job = await KbJob.create({
    entity_type: 'tutorial',
    entity_id: tut._id,
    version_id: tut._id,
    operation: 'INDEX',
    status: 'PENDING',
    idempotency_key: `tutorial:${tut._id}:INDEX`,
  });
  await processIngestionJob(job);
  res.status(201).json(new ApiResponse(201, await TutorialLink.findById(tut._id), 'Tutorial created and indexed'));
});

export const createAndPublishKnowledge = asyncHandler(async (req, res) => {
  const data = validate(createBakingKnowledgeSchema, req.body);
  const doc = await BakingKnowledge.create({ ...data, created_by: req.user._id, status: 'APPROVED' });
  const job = await KbJob.create({
    entity_type: 'baking_knowledge',
    entity_id: doc._id,
    version_id: doc._id,
    operation: 'INDEX',
    status: 'PENDING',
    idempotency_key: `bk:${doc._id}:INDEX`,
  });
  await processIngestionJob(job);
  res.status(201).json(new ApiResponse(201, await BakingKnowledge.findById(doc._id), 'Baking knowledge created and indexed'));
});

export const getJobStatus = asyncHandler(async (req, res) => {
  const job = await KbJob.findById(req.params.jobId).lean();
  if (!job) throw new ApiError(404, 'Job not found');
  res.status(200).json(new ApiResponse(200, job, 'Job fetched'));
});

export const listJobs = asyncHandler(async (req, res) => {
  const jobs = await KbJob.find().sort({ createdAt: -1 }).limit(50).lean();
  res.status(200).json(new ApiResponse(200, jobs, 'Jobs fetched'));
});

export const listAuditLogs = asyncHandler(async (req, res) => {
  const logs = await KbAuditLog.find().sort({ timestamp: -1 }).limit(100).lean();
  res.status(200).json(new ApiResponse(200, logs, 'Audit logs fetched'));
});

export const uploadPdfKnowledge = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'PDF file is required');
  }
  const title = (req.body.title || req.file.originalname.replace(/\.pdf$/i, '')).trim().slice(0, 150);
  const language = ['en', 'ur', 'roman_ur'].includes(req.body.language) ? req.body.language : 'en';
  const contentTypes = createBakingKnowledgeSchema.extract('content_type').describe().allow || [];
  const contentType = contentTypes.includes(req.body.content_type) ? req.body.content_type : 'baking_science';
  // review (default): one DRAFT per recipe/section. document: one DRAFT for the whole file.
  const mode = (req.query.mode || req.body.mode) === 'document' ? 'document' : 'review';

  try {
    if (mode === 'document') {
      const result = await ingestPdfKnowledge({ buffer: req.file.buffer, title, language, contentType, userId: req.user._id, publish: false });
      return res.status(201).json(new ApiResponse(201, result, 'PDF stored as a draft document. Review and publish it to make it searchable.'));
    }
    const result = await ingestPdfForReview({
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      title,
      language,
      contentType,
      userId: req.user._id,
      requestId: req.id,
    });
    const c = result.import.counts;
    return res
      .status(201)
      .json(new ApiResponse(201, result, `PDF split into ${c.created} draft(s) for review (${c.duplicate_existing} duplicate, ${c.skipped} skipped, ${c.failed} failed). Nothing is published until approved.`));
  } catch (err) {
    if (err.statusCode === 400 || err.statusCode === 409) throw new ApiError(err.statusCode, err.message);
    throw err;
  }
});

// ---------------------------------------------------------------------------
// Review flow for articles and tutorials (DRAFT -> PENDING_REVIEW -> APPROVED -> PUBLISHED)
// ---------------------------------------------------------------------------
const REVIEW_KINDS = { articles: 'article', tutorials: 'tutorial' };

function reviewKind(req) {
  const kind = REVIEW_KINDS[req.reviewKind];
  if (!kind) throw new ApiError(404, 'Unknown content kind');
  return kind;
}

function assertObjectId(id) {
  if (!/^[a-f0-9]{24}$/i.test(String(id))) throw new ApiError(400, 'Invalid id');
}

const updateDraftSchemas = {
  article: createBakingKnowledgeSchema.fork(['title', 'content', 'content_type'], (s) => s.optional()),
  tutorial: createTutorialSchema.fork(['title', 'exact_url'], (s) => s.optional()),
};

export const listReviewContent = asyncHandler(async (req, res) => {
  const kind = reviewKind(req);
  const result = await reviewService.listContent(kind, req.query);
  res.status(200).json(new ApiResponse(200, result, 'Content fetched'));
});

export const getReviewContent = asyncHandler(async (req, res) => {
  const kind = reviewKind(req);
  assertObjectId(req.params.id);
  res.status(200).json(new ApiResponse(200, await reviewService.getContent(kind, req.params.id), 'Content fetched'));
});

export const updateReviewDraft = asyncHandler(async (req, res) => {
  const kind = reviewKind(req);
  assertObjectId(req.params.id);
  // noDefaults: a partial edit must not reset fields it does not mention (e.g. tags -> []).
  const { error, value: data } = updateDraftSchemas[kind].validate(req.body, { abortEarly: false, stripUnknown: true, noDefaults: true });
  if (error) throw new ApiError(400, error.details.map((d) => d.message).join('; '));
  const doc = await reviewService.updateDraft(kind, req.params.id, data, req.user._id, req.id);
  res.status(200).json(new ApiResponse(200, doc, 'Draft updated'));
});

export const reviewAction = asyncHandler(async (req, res) => {
  const kind = reviewKind(req);
  assertObjectId(req.params.id);
  const { action } = req.params;
  let result;
  if (action === 'submit') result = await reviewService.submit(kind, req.params.id, req.user._id, req.id);
  else if (action === 'approve') result = await reviewService.approve(kind, req.params.id, req.user._id, req.id);
  else if (action === 'reject') {
    const { reason } = validate(rejectRecipeSchema, req.body);
    result = await reviewService.reject(kind, req.params.id, reason, req.user._id, req.id);
  } else if (action === 'publish') {
    result = await reviewService.publish(kind, req.params.id, req.user._id, req.id);
    if (!result.workerResult?.ok) {
      return res.status(502).json(new ApiResponse(502, result, `Indexing failed: ${result.workerResult?.error || 'unknown error'}`));
    }
  } else if (action === 'archive') result = await reviewService.archive(kind, req.params.id, req.user._id, req.id);
  else throw new ApiError(404, 'Unknown action');
  res.status(200).json(new ApiResponse(200, result, `${kind} ${action} done`));
});

/** Bulk submit/approve/reject for the review queue. Publish stays one at a time (it indexes). */
export const bulkReview = asyncHandler(async (req, res) => {
  const { items, action, reason } = validate(
    Joi.object({
      action: Joi.string().valid('submit', 'approve', 'reject').required(),
      reason: Joi.string().trim().min(3).max(500).when('action', { is: 'reject', then: Joi.required() }),
      items: Joi.array()
        .items(Joi.object({ kind: Joi.string().valid('recipe', 'article', 'tutorial').required(), id: Joi.string().hex().length(24).required() }))
        .min(1)
        .max(100)
        .required(),
    }),
    req.body
  );
  const results = [];
  for (const { kind, id } of items) {
    try {
      if (kind === 'recipe') {
        if (action === 'submit') await kbService.submitRecipeForReview(id, req.user._id, req.id);
        else if (action === 'approve') await kbService.approveRecipeVersion(id, req.user._id, req.id);
        else await kbService.rejectRecipeVersion(id, reason, req.user._id, req.id);
      } else if (action === 'reject') {
        await reviewService.reject(kind, id, reason, req.user._id, req.id);
      } else {
        await reviewService[action](kind, id, req.user._id, req.id);
      }
      results.push({ kind, id, ok: true });
    } catch (err) {
      results.push({ kind, id, ok: false, error: err.message });
    }
  }
  res.status(200).json(new ApiResponse(200, { action, results }, 'Bulk review done'));
});

// ---------------------------------------------------------------------------
// Bulk JSON knowledge import
// ---------------------------------------------------------------------------
function readImportPackage(req) {
  if (req.file) {
    try {
      return { pkg: JSON.parse(req.file.buffer.toString('utf8').replace(/^﻿/, '')), fileName: req.file.originalname };
    } catch (err) {
      throw new ApiError(400, `The file is not valid JSON: ${err.message}`);
    }
  }
  if (!req.body || typeof req.body !== 'object' || !Object.keys(req.body).length) {
    throw new ApiError(400, 'Send the package as a JSON body or as a .json file in the "file" field');
  }
  return { pkg: req.body, fileName: undefined };
}

export const createImport = asyncHandler(async (req, res) => {
  const { pkg, fileName } = readImportPackage(req);
  const dryRun = String(req.query.dry_run ?? 'true').toLowerCase() !== 'false';
  let batch = await importService.createImport({ pkg, fileName, userId: req.user._id });
  if (!dryRun && batch.status === 'VALIDATED') {
    batch = await importService.commitImport(String(batch._id), { onDuplicate: req.query.on_duplicate || 'skip' }, req.user._id, req.id);
  }
  const code = batch.status === 'REJECTED' ? 422 : 201;
  res.status(code).json(new ApiResponse(code, batch, batch.status === 'REJECTED' ? 'Package rejected' : dryRun ? 'Package validated (dry run, nothing created)' : 'Package imported as drafts'));
});

export const commitImport = asyncHandler(async (req, res) => {
  const onDuplicate = req.query.on_duplicate || req.body?.on_duplicate || 'skip';
  const batch = await importService.commitImport(req.params.id, { onDuplicate }, req.user._id, req.id);
  res.status(200).json(new ApiResponse(200, batch, 'Import committed as drafts'));
});

export const listImports = asyncHandler(async (req, res) => {
  res.status(200).json(new ApiResponse(200, await importService.listImports(req.query), 'Imports fetched'));
});

export const getImport = asyncHandler(async (req, res) => {
  res.status(200).json(new ApiResponse(200, await importService.getImport(req.params.id), 'Import fetched'));
});

export const getImportErrors = asyncHandler(async (req, res) => {
  res.status(200).json(new ApiResponse(200, await importService.getImportErrors(req.params.id), 'Import errors fetched'));
});
