/**
 * PDF review flow with the real recipe book, against a throwaway database.
 *   node tests/kb.pdf.review.runner.mjs
 * Checks that upload creates DRAFTs only (nothing published or indexed), that extraction keeps page
 * provenance, confidence and warnings, that re-uploads are refused, and that the live document stays live.
 */
import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';

const dbUri = (process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/bakery_db').replace(/\/[^/?]+(\?|$)/, '/bakery_kb_pdf_review_test$1');
process.env.LANCEDB_PATH = path.resolve('data/lancedb_pdf_review_test');

const { Recipe, RecipeVersion, BakingKnowledge, KnowledgeChunk, KnowledgeSource } = await import('../src/modules/knowledge/knowledge.model.js');
const { ingestPdfForReview, ingestPdfKnowledge, KB_UPLOAD_DIR } = await import('../src/modules/knowledge/knowledge.pdf.js');
const kb = await import('../src/modules/knowledge/knowledge.service.js');

let failures = 0;
const check = (name, cond, extra) => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && extra !== undefined ? `\n      ${JSON.stringify(extra).slice(0, 600)}` : ''}`);
  if (!cond) failures += 1;
};

const BOOK = 'Bakers Choice Recipe Book';
const buffer = fs.readFileSync('src/docs/Bakers-Choice-Recipe-Book.pdf');
const admin = new mongoose.Types.ObjectId();
let storedFile = null;
let fileExistedBefore = false;

try {
  await mongoose.connect(dbUri);
  await mongoose.connection.db.dropDatabase();

  // The currently published whole-book document (content stands in for the real one).
  const live = await BakingKnowledge.create({ title: BOOK, content: 'LIVE BOOK CONTENT -- 1 of 1 --', content_type: 'baking_science', status: 'PUBLISHED', created_by: admin });

  const sha = (await import('crypto')).createHash('sha256').update(buffer).digest('hex');
  storedFile = path.join(KB_UPLOAD_DIR, `${sha}.pdf`);
  fileExistedBefore = fs.existsSync(storedFile);

  const t0 = Date.now();
  const res = await ingestPdfForReview({ buffer, originalName: 'Bakers-Choice-Recipe-Book.pdf', title: BOOK, userId: admin, requestId: 'test' });
  const { counts, results, warnings } = res.import;
  console.log(`      ${counts.created} created, ${counts.skipped} skipped, ${counts.duplicate_existing} duplicate, ${counts.failed} failed in ${Date.now() - t0} ms`);

  const recipes = results.filter((r) => r.type === 'recipe' && r.status === 'created');
  const articles = results.filter((r) => r.type === 'article' && r.status === 'created');
  check('no section failed', counts.failed === 0, results.filter((r) => r.status === 'failed'));
  check('at least 20 recipe drafts extracted', recipes.length >= 20, recipes.length);
  check('knowledge sections became article drafts', articles.length >= 10, articles.length);
  check('divider pages skipped', counts.skipped >= 2, counts);

  check('all recipes are DRAFT', (await Recipe.countDocuments({ status: { $ne: 'DRAFT' } })) === 0 && (await RecipeVersion.countDocuments({ status: { $ne: 'DRAFT' } })) === 0);
  check('all new articles are DRAFT', (await BakingKnowledge.countDocuments({ _id: { $ne: live._id }, status: { $ne: 'DRAFT' } })) === 0);
  check('nothing indexed on upload', (await KnowledgeChunk.countDocuments()) === 0);

  const liveAfter = await BakingKnowledge.findById(live._id).lean();
  check('published book untouched and still live', liveAfter.status === 'PUBLISHED' && liveAfter.content === live.content);
  check('report warns that the live book stays published', warnings.some((w) => w.includes('stays live')), warnings);

  const src = await KnowledgeSource.findById(res.source._id).lean();
  check('original file stored outside public uploads', fs.existsSync(storedFile) && src.storage_uri === `data/kb_uploads/${sha}.pdf` && !KB_UPLOAD_DIR.includes(`${path.sep}uploads${path.sep}`));

  // Red Velvet: a clean two-page recipe.
  const rv = await Recipe.findOne({ title: /^Red Velvet With Cream Cheese Frosting$/i }).lean();
  const rvv = rv && (await RecipeVersion.findOne({ recipe_id: rv._id }).lean());
  check('Red Velvet: 11 ingredients, 6+ steps', rvv?.ingredients.length === 11 && rvv.steps.length >= 6, rvv && { ing: rvv.ingredients.length, steps: rvv.steps.length });
  check('Red Velvet: 350F, 8 servings, prep 15 / total 35', rvv?.oven?.temperature === 350 && rvv.oven.unit === 'F' && rvv.yield.value === 8 && rvv.timing.prep_minutes === 15 && rvv.timing.total_minutes === 35, rvv && { oven: rvv.oven, y: rvv.yield, t: rvv.timing });
  check('Red Velvet: fraction parsed (2½ cups flour)', rvv?.ingredients.some((i) => i.quantity === 2.5 && i.unit === 'cup' && /flour/i.test(i.name)));
  check('Red Velvet: page provenance + confidence', rvv?.extraction?.page_start === 21 && rvv.extraction.page_end === 22 && rvv.extraction.confidence > 0 && /pp\. 21-22/.test(rvv.provenance), rvv?.extraction);

  // Zebra: unmeasured lines are kept verbatim and flagged, never invented.
  const zb = await Recipe.findOne({ title: /^Zebra Marble Cake$/i }).lean();
  const zbv = zb && (await RecipeVersion.findOne({ recipe_id: zb._id }).lean());
  const unmeasured = zbv?.ingredients.filter((i) => i.quantity == null) || [];
  check('Zebra: unmeasured ingredients kept as raw_text without quantities', unmeasured.length >= 3 && unmeasured.every((i) => i.raw_text && i.unit == null), unmeasured);
  check('Zebra: low confidence with warnings', zbv?.extraction?.confidence < 0.6 && zbv.extraction.warnings.length >= 2, zbv?.extraction);

  // Re-uploading the identical file is refused.
  let again = null;
  try {
    await ingestPdfForReview({ buffer, originalName: 'copy.pdf', title: 'Copy', userId: admin });
  } catch (e) {
    again = e;
  }
  check('identical re-upload refused with 409', again?.statusCode === 409, again?.message);

  // Whole-document mode without publish: a new DRAFT; the live one is not modified.
  const docMode = await ingestPdfKnowledge({ buffer, title: BOOK, userId: admin, publish: false });
  check('document mode creates a separate DRAFT', docMode.article.status === 'DRAFT' && String(docMode.article._id) !== String(live._id) && (await BakingKnowledge.findById(live._id).lean()).status === 'PUBLISHED');

  // Reviewing one extracted recipe through to publish indexes it, including raw_text lines.
  await kb.submitRecipeForReview(zb._id, admin, 'test');
  await kb.approveRecipeVersion(zb._id, admin, 'test');
  await kb.publishRecipeVersion(zb._id, admin, 'test');
  const chunks = await KnowledgeChunk.find({ entity_id: zb._id, status: 'PUBLISHED' }).lean();
  check('approved recipe publishes and indexes', chunks.length > 0 && (await Recipe.findById(zb._id).lean()).status === 'PUBLISHED');
  check('indexed text keeps unmeasured lines verbatim', chunks.some((c) => /Sour Cream/i.test(c.text)), chunks.map((c) => c.text.slice(0, 200)));
} catch (err) {
  console.error(err);
  failures += 1;
} finally {
  await mongoose.connection.db?.dropDatabase().catch(() => {});
  await mongoose.disconnect();
  fs.rmSync(process.env.LANCEDB_PATH, { recursive: true, force: true });
  if (storedFile && !fileExistedBefore) fs.rmSync(storedFile, { force: true });
}

console.log(failures ? `\n${failures} CHECK(S) FAILED` : '\nALL PDF REVIEW CHECKS PASSED');
process.exit(failures ? 1 : 0);
