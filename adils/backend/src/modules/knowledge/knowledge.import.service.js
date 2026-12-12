/**
 * Bulk JSON knowledge import.
 *
 *   createImport  -> validates a package, detects duplicates, stores a per-record report (dry run).
 *   commitImport  -> creates DRAFT recipes / articles / tutorials for the valid records.
 *
 * Nothing is approved, published or indexed here: imported records go through the normal review flow.
 * Products, courses, orders and users can never be imported through this path.
 */
import crypto from 'crypto';
import mongoose from 'mongoose';
import { Recipe, RecipeVersion, BakingKnowledge, TutorialLink, KnowledgeSource, KbAuditLog } from './knowledge.model.js';
import { KbImportBatch } from './knowledge.import.model.js';
import {
  importPackageSchema,
  importRecipeSchema,
  importArticleSchema,
  importTutorialSchema,
  FORBIDDEN_SECTIONS,
  joiErrors,
} from './knowledge.import.validation.js';
import { createRecipeDraft, updateRecipeDraft } from './knowledge.service.js';
import { ApiError } from '../../utils/ApiError.js';

const MAX_PACKAGE_CHARS = 10_000_000;
const LIVE = { $nin: ['ARCHIVED', 'DELETED'] };
const SECTIONS = [
  { key: 'recipes', type: 'recipe', schema: importRecipeSchema },
  { key: 'articles', type: 'article', schema: importArticleSchema },
  { key: 'tutorials', type: 'tutorial', schema: importTutorialSchema },
];

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const normTitle = (t = '') => String(t).toLowerCase().replace(/\s+/g, ' ').trim();
const normUrl = (u = '') => String(u).trim().replace(/\/+$/, '').toLowerCase();
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const exactTitle = (t) => new RegExp(`^\\s*${escapeRe(String(t).trim())}\\s*$`, 'i');

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function provenanceText(batchId, source, record) {
  const own = typeof record.provenance === 'string' ? record.provenance : record.provenance ? JSON.stringify(record.provenance) : '';
  const parts = [`json_import:${batchId}`, `source=${source.title}`];
  if (source.reference) parts.push(`ref=${source.reference}`);
  if (record.external_id) parts.push(`external_id=${record.external_id}`);
  if (own) parts.push(own);
  return parts.join('; ').slice(0, 500);
}

async function findExisting(type, value) {
  if (type === 'recipe') {
    return Recipe.findOne({ title: exactTitle(value.title), language: value.language || 'en', status: LIVE }).select('_id status').lean();
  }
  if (type === 'article') {
    return BakingKnowledge.findOne({
      status: LIVE,
      $or: [{ checksum: sha256(value.content.trim()) }, { title: exactTitle(value.title), language: value.language || 'en' }],
    })
      .select('_id status')
      .lean();
  }
  const url = value.exact_url.trim().replace(/\/+$/, '');
  return TutorialLink.findOne({ exact_url: { $in: [url, `${url}/`] }, status: LIVE }).select('_id status').lean();
}

function packageKey(type, value) {
  if (type === 'recipe') return `${value.language || 'en'}|${normTitle(value.title)}`;
  if (type === 'tutorial') return normUrl(value.exact_url);
  return null; // articles use two keys (title and content), handled below
}

/**
 * Validates a whole package. Returns { packageErrors, results, records } where records holds the
 * validated (normalised) values in the same order as results. Writes nothing.
 */
export async function validatePackage(pkg) {
  const packageErrors = [];
  if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) {
    return { packageErrors: [{ path: '', message: 'Package must be a JSON object' }], results: [], records: [] };
  }

  for (const section of FORBIDDEN_SECTIONS) {
    if (pkg[section] !== undefined) {
      packageErrors.push({
        path: section,
        message: `'${section}' cannot be imported through a knowledge package. Manage it in its own admin screen.`,
      });
    }
  }

  const { error, value: shape } = importPackageSchema.validate(pkg, { abortEarly: false });
  if (error) {
    for (const e of joiErrors(error)) {
      if (!FORBIDDEN_SECTIONS.includes(e.path)) packageErrors.push(e);
    }
  }
  if (packageErrors.length) return { packageErrors, results: [], records: [] };

  const results = [];
  const records = [];
  const seen = new Map();

  for (const { key, type, schema } of SECTIONS) {
    const list = shape[key] || [];
    for (let index = 0; index < list.length; index += 1) {
      const raw = list[index];
      const base = { index, type, external_id: raw?.external_id ? String(raw.external_id).slice(0, 100) : undefined, title: raw?.title ? String(raw.title).slice(0, 200) : undefined };
      const { error: recErr, value } = schema.validate(raw, { abortEarly: false });
      if (recErr) {
        results.push({ ...base, status: 'invalid', issues: joiErrors(recErr).map((e) => ({ ...e, path: `${key}[${index}].${e.path}` })) });
        records.push(null);
        continue;
      }

      const keys = type === 'article' ? [`article|t|${value.language}|${normTitle(value.title)}`, `article|c|${sha256(value.content.trim())}`] : [`${type}|${packageKey(type, value)}`];
      const firstSeen = keys.map((k) => seen.get(k)).find((v) => v !== undefined);
      if (firstSeen !== undefined) {
        results.push({ ...base, status: 'duplicate_in_package', note: `Same as ${key}[${firstSeen}] in this package` });
        records.push(null);
        continue;
      }
      keys.forEach((k) => seen.set(k, index));

      const existing = await findExisting(type, value);
      if (existing) {
        results.push({ ...base, status: 'duplicate_existing', existing_id: String(existing._id), note: `Already exists (status ${existing.status})` });
      } else {
        results.push({ ...base, status: 'valid' });
      }
      records.push(value);
    }
  }

  return { packageErrors, results, records, shape };
}

function countResults(results) {
  const counts = { total: results.length, valid: 0, invalid: 0, duplicate_in_package: 0, duplicate_existing: 0, created: 0, skipped: 0, failed: 0 };
  for (const r of results) counts[r.status] = (counts[r.status] || 0) + 1;
  return counts;
}

function publicBatch(batch) {
  const obj = typeof batch.toObject === 'function' ? batch.toObject() : { ...batch };
  delete obj.package;
  return obj;
}

/** Dry run: validates and stores the report. The validated package is kept for commit. */
export async function createImport({ pkg, fileName, userId }) {
  const checksum = sha256(stableStringify(pkg ?? null));
  const { packageErrors, results, records, shape } = await validatePackage(pkg);

  const warnings = [];
  const previous = await KbImportBatch.findOne({ package_checksum: checksum, status: { $in: ['COMMITTED', 'PARTIAL'] } }).select('_id').lean();
  if (previous) warnings.push(`An identical package was already committed as import ${previous._id}. Its records will show as duplicates.`);

  const rejected = packageErrors.length > 0;
  const packageJson = rejected ? undefined : JSON.stringify(shape);
  if (packageJson && packageJson.length > MAX_PACKAGE_CHARS) {
    throw new ApiError(413, `Package is too large (max ${MAX_PACKAGE_CHARS / 1_000_000} MB of JSON). Split it into several imports.`);
  }
  const batch = await KbImportBatch.create({
    status: rejected ? 'REJECTED' : 'VALIDATED',
    package_checksum: checksum,
    package_version: rejected ? pkg?.package_version : shape.package_version,
    source: rejected ? {} : shape.source,
    file_name: fileName,
    counts: countResults(results),
    package_errors: packageErrors,
    warnings,
    results,
    // Stored as a JSON string: keeps the reviewed package byte-for-byte and avoids '$'/'.' key issues.
    package: rejected ? undefined : packageJson,
    created_by: userId,
  });
  return publicBatch(batch);
}

async function auditImport(actorId, entityType, entityId, batchId, requestId) {
  await KbAuditLog.create({
    actor_uid: actorId,
    action: 'IMPORT_DRAFT',
    entity_type: entityType,
    entity_id: entityId,
    version_id: entityId,
    reason: `json_import:${batchId}`,
    request_id: requestId,
  });
}

/**
 * Commit: creates DRAFT records for the valid entries of a validated import.
 * Duplicates are re-checked against the current database. on_duplicate=new_version creates a new
 * draft version of an existing recipe (never touching its published version); articles and
 * tutorials are always skipped when they already exist.
 */
export async function commitImport(batchId, { onDuplicate = 'skip' } = {}, userId, requestId) {
  if (!mongoose.isValidObjectId(batchId)) throw new ApiError(400, 'Invalid import id');
  if (!['skip', 'new_version'].includes(onDuplicate)) throw new ApiError(400, "on_duplicate must be 'skip' or 'new_version'");

  // Atomic claim: an import can be committed only once.
  const batch = await KbImportBatch.findOneAndUpdate({ _id: batchId, status: 'VALIDATED' }, { $set: { status: 'COMMITTING' } }, { returnDocument: 'after' }).select('+package');
  if (!batch) {
    const exists = await KbImportBatch.findById(batchId).select('status').lean();
    if (!exists) throw new ApiError(404, 'Import not found');
    throw new ApiError(409, `Import cannot be committed while its status is ${exists.status}`);
  }

  try {
    // Re-validate against the current database, so records created since the dry run are caught.
    const pkg = typeof batch.package === 'string' ? JSON.parse(batch.package) : batch.package;
    const { packageErrors, results, records } = await validatePackage(pkg);
    if (packageErrors.length) throw new ApiError(422, 'Stored package no longer validates; create a new import');
    const source = pkg.source;

    const knowledgeSource = await KnowledgeSource.create({
      type: 'json_import',
      title: source.title,
      source_format: 'json',
      checksum: batch.package_checksum,
      storage_uri: `kb_import_batches/${batch._id}`,
      owner_uid: userId,
      visibility: 'admin',
      status: 'DRAFT',
    });

    for (let i = 0; i < results.length; i += 1) {
      const result = results[i];
      const record = records[i];
      if (!record || result.status === 'invalid' || result.status === 'duplicate_in_package') {
        if (result.status !== 'invalid') result.status = 'skipped';
        continue;
      }
      const { external_id: _ext, provenance: _prov, ...data } = record;
      const provenance = provenanceText(batch._id, source, record);

      try {
        if (result.status === 'duplicate_existing') {
          if (onDuplicate !== 'new_version' || result.type !== 'recipe') {
            result.status = 'skipped';
            result.note = `${result.note}. Skipped${result.type !== 'recipe' && onDuplicate === 'new_version' ? ' (new_version applies to recipes only)' : ''}.`;
            continue;
          }
          const latest = await RecipeVersion.findOne({ recipe_id: result.existing_id }).sort({ version_number: -1 }).select('status').lean();
          if (latest && ['DRAFT', 'REJECTED'].includes(latest.status)) {
            result.status = 'skipped';
            result.note = 'The existing recipe already has an unpublished draft. Review or edit that draft instead.';
            continue;
          }
          const { version } = await updateRecipeDraft(result.existing_id, { ...data, source_id: knowledgeSource._id, provenance }, userId, requestId);
          result.status = 'created';
          result.created_id = String(version._id);
          result.note = `New draft version ${version.version_number} of existing recipe ${result.existing_id}`;
          continue;
        }

        if (result.type === 'recipe') {
          const { recipe } = await createRecipeDraft({ ...data, source_id: knowledgeSource._id, provenance }, userId, requestId);
          result.created_id = String(recipe._id);
        } else if (result.type === 'article') {
          const doc = await BakingKnowledge.create({
            ...data,
            source_id: knowledgeSource._id,
            source_page_or_section: data.source_page_or_section || provenance.slice(0, 200),
            checksum: sha256(data.content.trim()),
            status: 'DRAFT',
            created_by: userId,
          });
          await auditImport(userId, 'baking_knowledge', doc._id, batch._id, requestId);
          result.created_id = String(doc._id);
        } else {
          const doc = await TutorialLink.create({ ...data, exact_url: data.exact_url.trim(), source_id: knowledgeSource._id, status: 'DRAFT' });
          await auditImport(userId, 'tutorial', doc._id, batch._id, requestId);
          result.created_id = String(doc._id);
        }
        result.status = 'created';
      } catch (err) {
        result.status = 'failed';
        result.issues = [{ path: `${result.type}[${result.index}]`, message: err.message?.slice(0, 500) || 'Failed to create' }];
      }
    }

    const counts = countResults(results);
    batch.results = results;
    batch.counts = counts;
    batch.on_duplicate = onDuplicate;
    batch.knowledge_source_id = knowledgeSource._id;
    batch.committed_by = userId;
    batch.committed_at = new Date();
    batch.status = counts.failed > 0 ? 'PARTIAL' : 'COMMITTED';
    await batch.save();
    return publicBatch(batch);
  } catch (err) {
    await KbImportBatch.updateOne({ _id: batch._id, status: 'COMMITTING' }, { $set: { status: 'VALIDATED' } });
    throw err;
  }
}

export async function listImports({ page = 1, limit = 20 } = {}) {
  const lim = Math.min(100, Math.max(1, Number(limit) || 20));
  const skip = (Math.max(1, Number(page) || 1) - 1) * lim;
  const [items, total] = await Promise.all([
    KbImportBatch.find().select('-results -package').sort({ createdAt: -1 }).skip(skip).limit(lim).lean(),
    KbImportBatch.countDocuments(),
  ]);
  return { items, total, page: Number(page) || 1, limit: lim };
}

export async function getImport(id) {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, 'Invalid import id');
  const batch = await KbImportBatch.findById(id).lean();
  if (!batch) throw new ApiError(404, 'Import not found');
  return batch;
}

export async function getImportErrors(id) {
  const batch = await getImport(id);
  return {
    _id: batch._id,
    status: batch.status,
    package_errors: batch.package_errors,
    records: batch.results.filter((r) => ['invalid', 'failed', 'duplicate_in_package', 'duplicate_existing'].includes(r.status) || (r.status === 'skipped' && r.note)),
  };
}
