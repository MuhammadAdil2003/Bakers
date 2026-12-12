import { createRequire } from 'module';
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { BakingKnowledge, KnowledgeSource, KbJob, KbAuditLog, Recipe } from './knowledge.model.js';
import { KbImportBatch } from './knowledge.import.model.js';
import { sha256, splitIntoPages, groupPagesIntoSections } from './knowledge.chunking.js';
import { looksLikeRecipe, extractRecipe, sectionText } from './knowledge.pdf.extract.js';
import { createRecipeSchema } from './knowledge.validation.js';
import { createRecipeDraft } from './knowledge.service.js';
import { processIngestionJob } from '../../workers/knowledge-ingestion.worker.js';

const require = createRequire(import.meta.url);
const { PDFParse } = require('pdf-parse');

/**
 * Repairs text-extraction artifacts common in designed PDFs:
 * ligature glyphs split from the rest of the word ("fl our" -> "flour", "fl uff y" -> "fluffy").
 */
export function cleanPdfText(text = '') {
  return String(text)
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, ' ')
    // "fl our", "fi ne", "briefl y": fi/fl ligatures, at the start of or inside a word.
    .replace(/(\b|[a-z])(ffi|ffl|fi|fl) (?=[a-z])/g, '$1$2')
    // "fl uff y", "eff ect", "coff ee": ff ligature, rejoined only before known word endings
    // so ordinary phrases like "off and" stay intact.
    .replace(
      /([a-z])ff (y|ed|er|ers|ered|ering|erent|erence|ing|ect|ects|ective|ectively|ort|orts|ee|icient|iciently|ord|ordable|ice)\b/g,
      '$1ff$2'
    )
    .replace(/[  ]{2,}/g, ' ');
}

/**
 * Extracts the full text of a PDF. Page separators ("-- N of M --") are kept so the
 * chunker can cite page numbers and keep recipe title pages with their recipes.
 */
export async function extractPdfText(buffer) {
  const parser = new PDFParse({ data: buffer });
  try {
    const parsed = await parser.getText();
    return { text: cleanPdfText(parsed.text || '').trim(), pageCount: parsed.total || parsed.pages?.length || 0 };
  } finally {
    await parser.destroy?.();
  }
}

/**
 * Whole-document mode.
 *  publish=true  (CLI `npm run index:pdf`, an explicit admin action): stores the PDF as approved knowledge
 *                and indexes it; a re-upload with the same title updates that document in place.
 *  publish=false (admin upload with mode=document): creates a new DRAFT document for review. A live document
 *                with the same title is never modified, so it stays published until a replacement is.
 */
export async function ingestPdfKnowledge({ buffer, title, language = 'en', contentType = 'baking_science', userId, publish = true }) {
  const { text, pageCount } = await extractPdfText(buffer);
  if (!text) {
    const err = new Error('Could not extract readable text from PDF');
    err.statusCode = 400;
    throw err;
  }

  const checksum = sha256(text);
  const now = new Date();

  if (!publish) {
    const dup = await BakingKnowledge.findOne({ checksum, status: { $nin: ['ARCHIVED', 'DELETED'] } }).select('_id status').lean();
    if (dup) {
      const err = new Error(`This PDF text is already stored as document ${dup._id} (status ${dup.status}).`);
      err.statusCode = 409;
      throw err;
    }
    const draftSource = await KnowledgeSource.create({ type: 'pdf', title, source_format: 'pdf', owner_uid: userId, status: 'DRAFT', checksum: crypto.createHash('sha256').update(buffer).digest('hex') });
    const draft = await BakingKnowledge.create({
      title,
      content: text,
      content_type: contentType,
      language,
      source_id: draftSource._id,
      created_by: userId,
      checksum,
      status: 'DRAFT',
      extraction: { method: 'pdf_document_v1', page_start: 1, page_end: pageCount },
    });
    await KbAuditLog.create({ actor_uid: userId, action: 'IMPORT_DRAFT', entity_type: 'baking_knowledge', entity_id: draft._id, version_id: draft._id, reason: `pdf:${draftSource._id}` });
    return { source: draftSource, article: draft, job: null, workerResult: null, stats: { pages: pageCount, characters: text.length } };
  }

  let doc = await BakingKnowledge.findOne({ title, status: { $nin: ['ARCHIVED', 'DELETED'] } });
  let source;

  if (doc) {
    source = doc.source_id ? await KnowledgeSource.findById(doc.source_id) : null;
    doc.content = text;
    doc.language = language;
    doc.content_type = contentType;
    doc.checksum = checksum;
    doc.version_number = (doc.version_number || 1) + 1;
    doc.status = 'APPROVED';
    doc.approved_by = userId;
    doc.approved_at = now;
    await doc.save();
  } else {
    source = await KnowledgeSource.create({
      type: 'pdf',
      title,
      source_format: 'pdf',
      owner_uid: userId,
      status: 'APPROVED',
      approved_by: userId,
      approved_at: now,
    });
    doc = await BakingKnowledge.create({
      title,
      content: text,
      content_type: contentType,
      language,
      source_id: source._id,
      created_by: userId,
      checksum,
      status: 'APPROVED',
      approved_by: userId,
      approved_at: now,
    });
  }

  const job = await KbJob.create({
    entity_type: 'baking_knowledge',
    entity_id: doc._id,
    version_id: doc._id,
    operation: 'INDEX',
    status: 'PENDING',
    idempotency_key: `pdf:${doc._id}:INDEX:v${doc.version_number || 1}:${checksum.slice(0, 12)}:${now.getTime()}`,
  });

  const workerResult = await processIngestionJob(job);
  return {
    source,
    article: await BakingKnowledge.findById(doc._id),
    job,
    workerResult,
    stats: { pages: pageCount, characters: text.length },
  };
}

// ---------------------------------------------------------------------------
// Review mode: PDF -> reviewable DRAFT recipes and knowledge sections (nothing is published)
// ---------------------------------------------------------------------------
export const KB_UPLOAD_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../data/kb_uploads');
const MIN_SECTION_LETTERS = 200; // divider pages ("Extra Recipes", "Icings And Frostings")
const LIVE_STATES = { $nin: ['ARCHIVED', 'DELETED'] };
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const exactTitle = (t) => new RegExp(`^\\s*${escapeRe(String(t).trim())}\\s*$`, 'i');

function httpError(statusCode, message, extra = {}) {
  const err = new Error(message);
  err.statusCode = statusCode;
  Object.assign(err, extra);
  return err;
}

function pagesLabel(a, b) {
  if (a == null) return '';
  return a === b ? `p. ${a}` : `pp. ${a}-${b}`;
}

/**
 * Stores the original PDF (outside the public /uploads folder), splits it into sections and creates
 * one DRAFT per section: a RecipeVersion when the section reads like a recipe, otherwise a
 * BakingKnowledge article. Every draft carries page provenance, a confidence score and warnings.
 * Identical files are rejected; titles that already exist are flagged and not duplicated.
 * The currently published documents are not touched.
 */
export async function ingestPdfForReview({ buffer, originalName, title, language = 'en', contentType = 'baking_science', userId, requestId }) {
  const fileSha = crypto.createHash('sha256').update(buffer).digest('hex');
  const previous = await KnowledgeSource.findOne({ checksum: fileSha, source_format: 'pdf', status: LIVE_STATES }).select('_id title createdAt').lean();
  if (previous) {
    throw httpError(409, `This PDF was already uploaded as "${previous.title}" (source ${previous._id}). Review its drafts instead of uploading it again.`, { existingSourceId: String(previous._id) });
  }

  const { text, pageCount } = await extractPdfText(buffer);
  if (!text || (text.match(/\p{L}/gu) || []).length < 50) {
    throw httpError(400, 'No readable text found in this PDF. Scanned PDFs need OCR before upload; nothing was stored.');
  }

  await fs.mkdir(KB_UPLOAD_DIR, { recursive: true });
  const storedPath = path.join(KB_UPLOAD_DIR, `${fileSha}.pdf`);
  await fs.writeFile(storedPath, buffer);

  const source = await KnowledgeSource.create({
    type: 'pdf',
    title,
    storage_uri: `data/kb_uploads/${fileSha}.pdf`,
    source_format: 'pdf',
    checksum: fileSha,
    owner_uid: userId,
    visibility: 'admin',
    status: 'DRAFT',
  });

  const sections = groupPagesIntoSections(splitIntoPages(text));
  const results = [];

  for (let index = 0; index < sections.length; index += 1) {
    const section = sections[index];
    const pages = pagesLabel(section.pageStart, section.pageEnd);
    const raw = section.bodies.join('\n');
    const base = { index, pages, title: (section.heading || title).slice(0, 200) };
    const provenance = `pdf:${fileSha.slice(0, 16)}; file=${(originalName || title).slice(0, 120)}; ${pages}`;

    try {
      if ((raw.match(/\p{L}/gu) || []).length < MIN_SECTION_LETTERS) {
        results.push({ ...base, type: 'article', status: 'skipped', note: 'Divider or near-empty page' });
        continue;
      }

      if (looksLikeRecipe(raw)) {
        const { recipe, confidence, warnings } = extractRecipe(section, { language });
        const { error, value } = createRecipeSchema.validate(recipe, { abortEarly: false });
        if (!error) {
          const existing = await Recipe.findOne({ title: exactTitle(value.title), language: value.language, status: LIVE_STATES }).select('_id status').lean();
          if (existing) {
            results.push({ ...base, type: 'recipe', status: 'duplicate_existing', existing_id: String(existing._id), confidence, warnings, note: `A recipe with this title already exists (status ${existing.status}); no draft created` });
            continue;
          }
          const extraction = { method: 'pdf_recipe_v1', confidence, warnings, page_start: section.pageStart, page_end: section.pageEnd, file_sha256: fileSha };
          const { recipe: created } = await createRecipeDraft({ ...value, source_id: source._id, provenance, extraction }, userId, requestId);
          results.push({ ...base, type: 'recipe', status: 'created', created_id: String(created._id), confidence, warnings });
          continue;
        }
        // Could not form a valid recipe: keep the text as a knowledge draft so nothing is lost.
        base.fallback = `Recipe extraction failed validation (${error.details.map((d) => d.message).join('; ').slice(0, 200)}); stored as a knowledge draft`;
      }

      const content = sectionText(section);
      const checksum = sha256(content);
      const articleTitle = `${title}: ${base.title}`.slice(0, 200);
      const existing = await BakingKnowledge.findOne({ status: LIVE_STATES, $or: [{ checksum }, { title: exactTitle(articleTitle), language }] }).select('_id status').lean();
      if (existing) {
        results.push({ ...base, type: 'article', status: 'duplicate_existing', existing_id: String(existing._id), note: `Same section already exists (status ${existing.status}); no draft created` });
        continue;
      }
      const warnings = base.fallback ? [base.fallback] : [];
      delete base.fallback;
      const doc = await BakingKnowledge.create({
        title: articleTitle,
        content,
        content_type: contentType,
        language,
        source_id: source._id,
        source_page_or_section: pages,
        checksum,
        status: 'DRAFT',
        created_by: userId,
        extraction: { method: 'pdf_section_v1', confidence: warnings.length ? 0.5 : 0.9, warnings, page_start: section.pageStart, page_end: section.pageEnd, file_sha256: fileSha },
      });
      await KbAuditLog.create({ actor_uid: userId, action: 'IMPORT_DRAFT', entity_type: 'baking_knowledge', entity_id: doc._id, version_id: doc._id, reason: `pdf:${source._id}`, request_id: requestId });
      results.push({ ...base, type: 'article', status: 'created', created_id: String(doc._id), confidence: doc.extraction.confidence, warnings });
    } catch (err) {
      delete base.fallback;
      results.push({ ...base, type: 'article', status: 'failed', issues: [{ path: `section[${index}]`, message: String(err.message).slice(0, 300) }] });
    }
  }

  const counts = { total: results.length, valid: 0, invalid: 0, duplicate_in_package: 0, duplicate_existing: 0, created: 0, skipped: 0, failed: 0 };
  for (const r of results) counts[r.status] += 1;

  const live = await BakingKnowledge.findOne({ title: exactTitle(title), status: 'PUBLISHED' }).select('_id').lean();
  const warnings = [];
  if (live) {
    warnings.push(`The published document "${title}" (${live._id}) stays live. Archive it after its reviewed replacements are published, or answers will cite both.`);
  }

  const batch = await KbImportBatch.create({
    kind: 'pdf',
    status: counts.failed ? 'PARTIAL' : 'COMMITTED',
    package_checksum: fileSha,
    source: { title, file: originalName, storage_uri: source.storage_uri, pages: pageCount },
    file_name: originalName,
    counts,
    warnings,
    results,
    knowledge_source_id: source._id,
    created_by: userId,
    committed_by: userId,
    committed_at: new Date(),
  });

  return { import: batch.toObject(), source, stats: { pages: pageCount, characters: text.length, sections: sections.length } };
}
