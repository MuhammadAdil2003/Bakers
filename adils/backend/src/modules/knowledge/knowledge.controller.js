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
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { PDFParse } = require('pdf-parse');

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
  const parser = new PDFParse({ data: req.file.buffer });
  const parsed = await parser.getText();
  const text = (parsed.text || '').trim();
  if (!text) {
    throw new ApiError(400, 'Could not extract readable text from PDF');
  }

  const title = (req.body.title || req.file.originalname.replace(/\.pdf$/i, '')).trim();
  const language = ['en', 'ur', 'roman_ur'].includes(req.body.language) ? req.body.language : 'en';
  const contentType = req.body.content_type || 'baking_science';

  const source = await KnowledgeSource.create({
    type: 'pdf',
    title,
    source_format: 'pdf',
    owner_uid: req.user._id,
    status: 'APPROVED',
    approved_by: req.user._id,
    approved_at: new Date(),
  });

  const doc = await BakingKnowledge.create({
    title,
    content: text.slice(0, 50000),
    content_type: contentType,
    language,
    source_id: source._id,
    created_by: req.user._id,
    status: 'APPROVED',
    approved_by: req.user._id,
    approved_at: new Date(),
  });

  const job = await KbJob.create({
    entity_type: 'baking_knowledge',
    entity_id: doc._id,
    version_id: doc._id,
    operation: 'INDEX',
    status: 'PENDING',
    idempotency_key: `pdf:${doc._id}:INDEX`,
  });

  const workerResult = await processIngestionJob(job);
  res.status(201).json(
    new ApiResponse(201, { source, article: await BakingKnowledge.findById(doc._id), job, workerResult }, 'PDF uploaded and indexed')
  );
});
