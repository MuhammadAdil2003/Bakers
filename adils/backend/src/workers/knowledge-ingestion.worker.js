import {
  Recipe,
  RecipeVersion,
  TutorialLink,
  BakingKnowledge,
  KnowledgeChunk,
  KbJob,
} from '../modules/knowledge/knowledge.model.js';
import {
  buildRecipeChunks,
  buildTutorialChunks,
  buildBakingKnowledgeChunks,
} from '../modules/knowledge/knowledge.chunking.js';
import { embedBatch, EMBEDDING_MODEL_NAME } from '../providers/embedding.provider.js';
import {
  upsertChunks as upsertLanceChunks,
  publishVersion as publishLanceVersion,
  retireOldVersions as retireLanceOldVersions,
  deleteByEntity as deleteLanceByEntity,
  deleteStaleChunks as deleteLanceStaleChunks,
} from '../providers/vector.provider.js';

const LEASE_MS = 60_000;

export async function claimNextJob() {
  const now = new Date();
  const lockUntil = new Date(now.getTime() + LEASE_MS);

  return KbJob.findOneAndUpdate(
    {
      status: { $in: ['PENDING', 'FAILED'] },
      $or: [{ locked_until: null }, { locked_until: { $lt: now } }],
    },
    {
      $set: { status: 'RUNNING', locked_until: lockUntil, started_at: now },
      $inc: { attempts: 1 },
    },
    { sort: { createdAt: 1 }, new: true }
  );
}

export async function processIngestionJob(job, options = {}) {
  try {
    if (job.operation === 'DELETE_CHUNKS') {
      await KnowledgeChunk.deleteMany({
        entity_type: job.entity_type,
        entity_id: job.entity_id,
      });
      await deleteLanceByEntity(job.entity_type, job.entity_id);
      job.status = 'COMPLETED';
      job.completed_at = new Date();
      job.locked_until = null;
      await job.save();
      return { ok: true, deleted: true };
    }

    // Optional fault injection for testing failure & rollback
    if (options.simulateFailure) {
      throw new Error('Simulated indexing failure');
    }

    let rawChunks = [];
    let versionDoc = null;

    if (job.entity_type === 'recipe') {
      versionDoc = await RecipeVersion.findById(job.version_id);
      if (!versionDoc) throw new Error(`RecipeVersion ${job.version_id} not found`);
      if (!['APPROVED', 'INDEXING', 'INDEX_FAILED', 'PUBLISHED'].includes(versionDoc.status)) {
        throw new Error(`RecipeVersion ${job.version_id} is not approved (status=${versionDoc.status})`);
      }
      versionDoc.status = 'INDEXING';
      await versionDoc.save();
      rawChunks = buildRecipeChunks(versionDoc);
    } else if (job.entity_type === 'tutorial') {
      const tut = await TutorialLink.findById(job.entity_id);
      if (!tut) throw new Error(`TutorialLink ${job.entity_id} not found`);
      rawChunks = buildTutorialChunks(tut);
    } else if (job.entity_type === 'baking_knowledge') {
      const bk = await BakingKnowledge.findById(job.entity_id);
      if (!bk) throw new Error(`BakingKnowledge ${job.entity_id} not found`);
      rawChunks = buildBakingKnowledgeChunks(bk);
    }

    if (rawChunks.length === 0) {
      throw new Error('No chunks generated for entity');
    }

    const embeddings = await embedBatch(rawChunks.map((c) => c.normalized_text));

    // Upsert chunks idempotently in STAGING (MongoDB + LanceDB)
    const stagedDocs = [];
    for (let i = 0; i < rawChunks.length; i++) {
      const c = rawChunks[i];
      const doc = {
        ...c,
        embedding: embeddings[i],
        embedding_model: EMBEDDING_MODEL_NAME,
        status: 'STAGING',
      };
      stagedDocs.push(doc);
      await KnowledgeChunk.findOneAndUpdate(
        { chunk_id: c.chunk_id },
        { $set: doc },
        { upsert: true, new: true }
      );
    }
    await upsertLanceChunks(stagedDocs);

    // Remove chunks of this same version that the chunker no longer produces (re-index with a new layout).
    const keepIds = rawChunks.map((c) => c.chunk_id);
    await KnowledgeChunk.deleteMany({
      entity_type: job.entity_type,
      entity_id: job.entity_id,
      version_id: job.version_id,
      chunk_id: { $nin: keepIds },
    });
    await deleteLanceStaleChunks(job.entity_type, job.entity_id, job.version_id, keepIds);

    // Verify staged chunks
    const stagedCount = await KnowledgeChunk.countDocuments({
      entity_type: job.entity_type,
      entity_id: job.entity_id,
      version_id: job.version_id,
      status: 'STAGING',
    });

    if (stagedCount !== rawChunks.length) {
      throw new Error(`Verification failed: expected ${rawChunks.length} chunks, found ${stagedCount}`);
    }

    // Atomic activation: retire old chunks, publish new chunks in MongoDB + LanceDB
    await KnowledgeChunk.updateMany(
      {
        entity_type: job.entity_type,
        entity_id: job.entity_id,
        version_id: { $ne: job.version_id },
        status: 'PUBLISHED',
      },
      { $set: { status: 'RETIRED' } }
    );
    await retireLanceOldVersions(job.entity_type, job.entity_id, job.version_id);

    await KnowledgeChunk.updateMany(
      {
        entity_type: job.entity_type,
        entity_id: job.entity_id,
        version_id: job.version_id,
      },
      { $set: { status: 'PUBLISHED' } }
    );
    await publishLanceVersion(job.entity_type, job.entity_id, job.version_id);

    const now = new Date();
    if (job.entity_type === 'recipe' && versionDoc) {
      versionDoc.status = 'PUBLISHED';
      versionDoc.published_at = now;
      await versionDoc.save();

      await Recipe.findByIdAndUpdate(job.entity_id, {
        $set: {
          active_version_id: versionDoc._id,
          status: 'PUBLISHED',
          title: versionDoc.title,
          language: versionDoc.language,
          category_id: versionDoc.category_id,
          alternate_names: versionDoc.alternate_names,
        },
      });
    } else if (job.entity_type === 'tutorial') {
      await TutorialLink.findByIdAndUpdate(job.entity_id, {
        $set: { status: 'PUBLISHED', last_verified_at: now },
      });
    } else if (job.entity_type === 'baking_knowledge') {
      await BakingKnowledge.findByIdAndUpdate(job.entity_id, {
        $set: { status: 'PUBLISHED', published_at: now },
      });
    }

    job.status = 'COMPLETED';
    job.completed_at = now;
    job.locked_until = null;
    job.error_code = null;
    job.error_message = null;
    await job.save();

    return { ok: true, chunks: stagedCount };
  } catch (err) {
    if (job.entity_type === 'recipe') {
      await RecipeVersion.findByIdAndUpdate(job.version_id, {
        $set: { status: 'INDEX_FAILED' },
      });
    }
    job.status = job.attempts >= job.max_attempts ? 'DEAD_LETTER' : 'FAILED';
    job.error_code = 'INDEXING_ERROR';
    job.error_message = err.message;
    job.locked_until = null;
    await job.save();
    return { ok: false, error: err.message };
  }
}

export async function runPendingJobs(limit = 10) {
  const results = [];
  for (let i = 0; i < limit; i++) {
    const job = await claimNextJob();
    if (!job) break;
    const res = await processIngestionJob(job);
    results.push({ job_id: job._id, ...res });
  }
  return results;
}
