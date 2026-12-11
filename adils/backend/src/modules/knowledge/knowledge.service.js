import crypto from 'crypto';
import {
  Recipe,
  RecipeVersion,
  TutorialLink,
  BakingKnowledge,
  KnowledgeChunk,
  KbJob,
  KbAuditLog,
} from './knowledge.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { processIngestionJob } from '../../workers/knowledge-ingestion.worker.js';

function slugify(title) {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') +
    '-' +
    crypto.randomBytes(3).toString('hex')
  );
}

function computeChecksum(payload) {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

async function recordAudit({ actor_uid, action, entity_type, entity_id, version_id, before_hash, after_hash, reason, request_id }) {
  await KbAuditLog.create({
    actor_uid,
    action,
    entity_type,
    entity_id,
    version_id,
    before_hash,
    after_hash,
    reason,
    request_id,
  });
}

export async function createRecipeDraft(data, actorId, requestId) {
  const checksum = computeChecksum(data);
  const recipe = await Recipe.create({
    title: data.title,
    slug: slugify(data.title),
    category_id: data.category_id,
    language: data.language || 'en',
    alternate_names: data.alternate_names || [],
    status: 'DRAFT',
    latest_version_number: 1,
    created_by: actorId,
    updated_by: actorId,
  });

  const version = await RecipeVersion.create({
    ...data,
    recipe_id: recipe._id,
    version_number: 1,
    status: 'DRAFT',
    checksum,
    created_by: actorId,
  });

  await recordAudit({
    actor_uid: actorId,
    action: 'CREATE_DRAFT',
    entity_type: 'recipe',
    entity_id: recipe._id,
    version_id: version._id,
    after_hash: checksum,
    request_id: requestId,
  });

  return { recipe, version };
}

export async function updateRecipeDraft(recipeId, data, actorId, requestId) {
  const recipe = await Recipe.findById(recipeId);
  if (!recipe) throw new ApiError(404, 'Recipe not found');

  const latestVersion = await RecipeVersion.findOne({ recipe_id: recipeId }).sort({ version_number: -1 });
  if (data.expected_version && latestVersion && latestVersion.version_number !== data.expected_version) {
    throw new ApiError(409, 'Conflict: recipe was modified by another admin');
  }

  const checksum = computeChecksum(data);
  let version;

  // Never mutate an approved/published/indexing version; create a new immutable draft version
  if (!latestVersion || !['DRAFT', 'REJECTED'].includes(latestVersion.status)) {
    const nextNum = (latestVersion?.version_number || 0) + 1;
    version = await RecipeVersion.create({
      ...data,
      recipe_id: recipe._id,
      version_number: nextNum,
      status: 'DRAFT',
      checksum,
      created_by: actorId,
    });
    recipe.latest_version_number = nextNum;
    if (!recipe.active_version_id) {
      recipe.status = 'DRAFT';
    }
    recipe.updated_by = actorId;
    await recipe.save();
  } else {
    const beforeHash = latestVersion.checksum;
    Object.assign(latestVersion, data, { checksum, status: 'DRAFT', rejection_reason: undefined });
    await latestVersion.save();
    version = latestVersion;
    recipe.updated_by = actorId;
    await recipe.save();

    await recordAudit({
      actor_uid: actorId,
      action: 'UPDATE_DRAFT',
      entity_type: 'recipe',
      entity_id: recipe._id,
      version_id: version._id,
      before_hash: beforeHash,
      after_hash: checksum,
      request_id: requestId,
    });
    return { recipe, version };
  }

  await recordAudit({
    actor_uid: actorId,
    action: 'CREATE_NEW_VERSION_DRAFT',
    entity_type: 'recipe',
    entity_id: recipe._id,
    version_id: version._id,
    after_hash: checksum,
    request_id: requestId,
  });

  return { recipe, version };
}

export async function submitRecipeForReview(recipeId, actorId, requestId) {
  const version = await RecipeVersion.findOne({ recipe_id: recipeId }).sort({ version_number: -1 });
  if (!version) throw new ApiError(404, 'Recipe version not found');
  if (!['DRAFT', 'REJECTED'].includes(version.status)) {
    throw new ApiError(409, `Cannot submit version in status ${version.status}`);
  }
  version.status = 'PENDING_REVIEW';
  await version.save();

  const recipe = await Recipe.findById(recipeId);
  if (recipe && !recipe.active_version_id) {
    recipe.status = 'PENDING_REVIEW';
    await recipe.save();
  }

  await recordAudit({
    actor_uid: actorId,
    action: 'SUBMIT_REVIEW',
    entity_type: 'recipe',
    entity_id: recipeId,
    version_id: version._id,
    request_id: requestId,
  });

  return version;
}

export async function approveRecipeVersion(recipeId, actorId, requestId) {
  const version = await RecipeVersion.findOne({ recipe_id: recipeId }).sort({ version_number: -1 });
  if (!version) throw new ApiError(404, 'Recipe version not found');
  if (!['PENDING_REVIEW', 'DRAFT'].includes(version.status)) {
    throw new ApiError(409, `Cannot approve version in status ${version.status}`);
  }

  version.status = 'APPROVED';
  version.approved_by = actorId;
  version.approved_at = new Date();
  await version.save();

  const idempotencyKey = `recipe:${recipeId}:${version._id}:INDEX`;
  const job = await KbJob.findOneAndUpdate(
    { idempotency_key: idempotencyKey },
    {
      $setOnInsert: {
        entity_type: 'recipe',
        entity_id: recipeId,
        version_id: version._id,
        operation: 'INDEX',
        status: 'PENDING',
        idempotency_key: idempotencyKey,
      },
    },
    { upsert: true, new: true }
  );

  await recordAudit({
    actor_uid: actorId,
    action: 'APPROVE',
    entity_type: 'recipe',
    entity_id: recipeId,
    version_id: version._id,
    request_id: requestId,
  });

  return { version, job };
}

export async function rejectRecipeVersion(recipeId, reason, actorId, requestId) {
  const version = await RecipeVersion.findOne({ recipe_id: recipeId }).sort({ version_number: -1 });
  if (!version) throw new ApiError(404, 'Recipe version not found');
  version.status = 'REJECTED';
  version.rejection_reason = reason;
  await version.save();

  await recordAudit({
    actor_uid: actorId,
    action: 'REJECT',
    entity_type: 'recipe',
    entity_id: recipeId,
    version_id: version._id,
    reason,
    request_id: requestId,
  });

  return version;
}

export async function publishRecipeVersion(recipeId, actorId, requestId, { runWorkerInline = true } = {}) {
  const version = await RecipeVersion.findOne({ recipe_id: recipeId }).sort({ version_number: -1 });
  if (!version) throw new ApiError(404, 'Recipe version not found');
  if (!['APPROVED', 'INDEX_FAILED', 'PUBLISHED'].includes(version.status)) {
    throw new ApiError(409, `Cannot publish version in status ${version.status}. Must be APPROVED first.`);
  }

  const idempotencyKey = `recipe:${recipeId}:${version._id}:INDEX`;
  let job = await KbJob.findOne({ idempotency_key: idempotencyKey });
  if (!job) {
    job = await KbJob.create({
      entity_type: 'recipe',
      entity_id: recipeId,
      version_id: version._id,
      operation: 'INDEX',
      status: 'PENDING',
      idempotency_key: idempotencyKey,
    });
  } else if (job.status === 'FAILED' || job.status === 'DEAD_LETTER') {
    job.status = 'PENDING';
    await job.save();
  }

  let workerResult = null;
  if (runWorkerInline && job.status === 'PENDING') {
    workerResult = await processIngestionJob(job);
  }

  await recordAudit({
    actor_uid: actorId,
    action: 'PUBLISH',
    entity_type: 'recipe',
    entity_id: recipeId,
    version_id: version._id,
    request_id: requestId,
  });

  const updatedRecipe = await Recipe.findById(recipeId);
  const updatedVersion = await RecipeVersion.findById(version._id);
  return { recipe: updatedRecipe, version: updatedVersion, job, workerResult };
}

export async function archiveRecipe(recipeId, actorId, requestId) {
  const recipe = await Recipe.findById(recipeId);
  if (!recipe) throw new ApiError(404, 'Recipe not found');

  recipe.status = 'ARCHIVED';
  recipe.active_version_id = null;
  await recipe.save();

  // Immediately revoke retrieval eligibility
  await KnowledgeChunk.updateMany(
    { entity_type: 'recipe', entity_id: recipeId },
    { $set: { status: 'RETIRED' } }
  );

  const idempotencyKey = `recipe:${recipeId}:${Date.now()}:DELETE_CHUNKS`;
  const job = await KbJob.create({
    entity_type: 'recipe',
    entity_id: recipeId,
    version_id: recipe._id,
    operation: 'DELETE_CHUNKS',
    status: 'PENDING',
    idempotency_key: idempotencyKey,
  });

  await recordAudit({
    actor_uid: actorId,
    action: 'ARCHIVE',
    entity_type: 'recipe',
    entity_id: recipeId,
    request_id: requestId,
  });

  return { recipe, job };
}

export async function rollbackRecipe(recipeId, targetVersionId, reason, actorId, requestId) {
  const recipe = await Recipe.findById(recipeId);
  if (!recipe) throw new ApiError(404, 'Recipe not found');

  const targetVersion = await RecipeVersion.findOne({ _id: targetVersionId, recipe_id: recipeId });
  if (!targetVersion) throw new ApiError(404, 'Target version not found');

  targetVersion.status = 'APPROVED';
  await targetVersion.save();

  const idempotencyKey = `recipe:${recipeId}:${targetVersion._id}:REINDEX:${Date.now()}`;
  const job = await KbJob.create({
    entity_type: 'recipe',
    entity_id: recipeId,
    version_id: targetVersion._id,
    operation: 'REINDEX',
    status: 'PENDING',
    idempotency_key: idempotencyKey,
  });

  const workerResult = await processIngestionJob(job);

  await recordAudit({
    actor_uid: actorId,
    action: 'ROLLBACK',
    entity_type: 'recipe',
    entity_id: recipeId,
    version_id: targetVersion._id,
    reason,
    request_id: requestId,
  });

  return { recipe: await Recipe.findById(recipeId), version: targetVersion, job, workerResult };
}

export async function listRecipes({ status, category, language, q, page = 1, limit = 20 }) {
  const filter = {};
  if (status) filter.status = status;
  if (category) filter.category_id = category;
  if (language) filter.language = language;
  if (q) filter.title = { $regex: q, $options: 'i' };

  const skip = (Number(page) - 1) * Number(limit);
  const [items, total] = await Promise.all([
    Recipe.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(Number(limit)).lean(),
    Recipe.countDocuments(filter),
  ]);
  return { items, total, page: Number(page), limit: Number(limit) };
}

export async function getRecipeWithVersions(recipeId) {
  const recipe = await Recipe.findById(recipeId).lean();
  if (!recipe) throw new ApiError(404, 'Recipe not found');
  const versions = await RecipeVersion.find({ recipe_id: recipeId }).sort({ version_number: -1 }).lean();
  return { recipe, versions };
}
