/**
 * Bulk JSON import + article/tutorial review flow, against a throwaway database.
 *   node tests/kb.import.runner.mjs
 * Uses MONGO DB "bakery_kb_import_test" and a separate LanceDB folder. No LLM needed.
 */
import 'dotenv/config';
import path from 'path';
import fs from 'fs';
import mongoose from 'mongoose';

const base = (process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/bakery_db').replace(/\/[^/?]+(\?|$)/, '/bakery_kb_import_test$1');
process.env.LANCEDB_PATH = path.resolve('data/lancedb_import_test');

const { Recipe, RecipeVersion, BakingKnowledge, TutorialLink, KnowledgeChunk, KnowledgeSource, KbAuditLog } = await import('../src/modules/knowledge/knowledge.model.js');
const { KbImportBatch } = await import('../src/modules/knowledge/knowledge.import.model.js');
const imp = await import('../src/modules/knowledge/knowledge.import.service.js');
const review = await import('../src/modules/knowledge/knowledge.review.service.js');
const kb = await import('../src/modules/knowledge/knowledge.service.js');

let failures = 0;
const check = (name, cond, extra) => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && extra !== undefined ? `\n      ${JSON.stringify(extra).slice(0, 600)}` : ''}`);
  if (!cond) failures += 1;
};

const admin = new mongoose.Types.ObjectId();

const recipe = (title, extra = {}) => ({
  external_id: `ext-${title}`,
  title,
  category_id: 'cakes',
  yield: { value: 8, unit: 'servings' },
  ingredients: [
    { position: 1, name: 'flour', quantity: 250, unit: 'g' },
    { position: 2, name: 'chocolate chips', raw_text: 'a handful of chocolate chips, for decoration' },
  ],
  steps: [{ position: 1, instruction: 'Mix and bake at 180C for 30 minutes.', temperature: 180, temperature_unit: 'C' }],
  provenance: { page: 12, editor: 'test' },
  ...extra,
});

const pkg = {
  package_version: '1.0',
  source: { title: 'Test Bakery Pack', provided_by: 'QA', license: 'internal' },
  recipes: [
    recipe('Lemon Drizzle Cake'),
    recipe('Lemon drizzle  cake'), // same title, different spacing/case -> duplicate_in_package
    recipe('Broken Cake', { ingredients: [{ position: 1, name: 'sugar' }] }), // no qty/unit/raw_text -> invalid
    recipe('Sneaky Cake', { status: 'PUBLISHED' }), // server field -> invalid
  ],
  articles: [
    { title: 'Why cakes sink', content: 'Cakes sink when the oven door is opened too early or the batter is over-mixed.', content_type: 'troubleshooting' },
  ],
  tutorials: [{ title: 'Folding egg whites', exact_url: 'https://example.com/fold', access_level: 'public' }],
};

try {
  await mongoose.connect(base);
  await mongoose.connection.db.dropDatabase();

  // 1. Forbidden sections reject the whole package.
  const bad = await imp.createImport({ pkg: { ...pkg, products: [{ name: 'x', price: 1 }], orders: [] }, userId: admin });
  check('package with products/orders is REJECTED', bad.status === 'REJECTED' && bad.package_errors.some((e) => e.path === 'products') && bad.package_errors.some((e) => e.path === 'orders'), bad.package_errors);

  // 2. Unknown top-level key rejected.
  const unk = await imp.createImport({ pkg: { ...pkg, hack: 1 }, userId: admin });
  check('unknown top-level key is REJECTED', unk.status === 'REJECTED', unk.package_errors);

  // 3. Dry run report, nothing written.
  const dry = await imp.createImport({ pkg, fileName: 'pack.json', userId: admin });
  const byTitle = Object.fromEntries(dry.results.map((r) => [`${r.type}:${r.title}`, r.status]));
  check('dry run VALIDATED', dry.status === 'VALIDATED', dry);
  check('valid recipe reported valid', byTitle['recipe:Lemon Drizzle Cake'] === 'valid', byTitle);
  check('in-package duplicate detected', byTitle['recipe:Lemon drizzle  cake'] === 'duplicate_in_package', byTitle);
  check('missing quantity without raw_text is invalid', byTitle['recipe:Broken Cake'] === 'invalid', dry.results);
  check('server-controlled status field is invalid', byTitle['recipe:Sneaky Cake'] === 'invalid', dry.results);
  check('dry run created nothing', (await Recipe.countDocuments()) === 0 && (await BakingKnowledge.countDocuments()) === 0 && (await TutorialLink.countDocuments()) === 0);
  check('package not returned to the client', dry.package === undefined);

  // 4. Commit creates DRAFTs with provenance, never published/indexed.
  const done = await imp.commitImport(String(dry._id), {}, admin, 'test');
  check('commit COMMITTED with 3 created', done.status === 'COMMITTED' && done.counts.created === 3, done.counts);
  const r = await Recipe.findOne({ title: 'Lemon Drizzle Cake' }).lean();
  const v = await RecipeVersion.findOne({ recipe_id: r?._id }).lean();
  check('recipe is DRAFT', r?.status === 'DRAFT' && v?.status === 'DRAFT');
  check('raw_text ingredient kept', v?.ingredients?.[1]?.raw_text === 'a handful of chocolate chips, for decoration' && v.ingredients[1].quantity == null);
  check('provenance recorded', /json_import:.*source=Test Bakery Pack.*external_id=ext-Lemon Drizzle Cake.*"page":12/.test(v?.provenance || ''), v?.provenance);
  const src = await KnowledgeSource.findOne({ type: 'json_import' }).lean();
  check('KnowledgeSource json_import created and linked', src && String(v?.source_id) === String(src._id));
  const art = await BakingKnowledge.findOne({ title: 'Why cakes sink' }).lean();
  const tut = await TutorialLink.findOne({ exact_url: 'https://example.com/fold' }).lean();
  check('article and tutorial are DRAFT', art?.status === 'DRAFT' && tut?.status === 'DRAFT');
  check('nothing indexed by import', (await KnowledgeChunk.countDocuments()) === 0);
  check('audit logs written', (await KbAuditLog.countDocuments({ action: { $in: ['CREATE_DRAFT', 'IMPORT_DRAFT'] } })) === 3);

  // 5. Commit twice is refused.
  let again = null;
  try {
    await imp.commitImport(String(dry._id), {}, admin, 'test');
  } catch (e) {
    again = e;
  }
  check('second commit refused (409)', again?.statusCode === 409 || again?.status === 409, again?.message);

  // 6. Re-importing: existing duplicates are detected and skipped by default.
  const dry2 = await imp.createImport({ pkg, userId: admin });
  const statuses2 = dry2.results.filter((x) => x.status === 'duplicate_existing').map((x) => x.type).sort();
  check('re-import flags existing recipe/article/tutorial', JSON.stringify(statuses2) === JSON.stringify(['article', 'recipe', 'tutorial']), dry2.results);
  check('identical package warning', dry2.warnings.length === 1, dry2.warnings);

  // 7. Review flow: article draft -> publish needs approval first.
  let early = null;
  try {
    await review.publish('article', art._id, admin, 'test');
  } catch (e) {
    early = e;
  }
  check('cannot publish an unapproved draft', !!early && /approve it first/.test(early.message), early?.message);
  await review.submit('article', art._id, admin, 'test');
  await review.approve('article', art._id, admin, 'test');
  const pub = await review.publish('article', art._id, admin, 'test');
  check('published article indexed', pub.workerResult?.ok && pub.item.status === 'PUBLISHED' && (await KnowledgeChunk.countDocuments({ entity_id: art._id, status: 'PUBLISHED' })) > 0, pub.workerResult);

  // 8. Published recipe + on_duplicate=new_version -> new draft version, published one untouched.
  await kb.submitRecipeForReview(r._id, admin, 'test');
  await kb.approveRecipeVersion(r._id, admin, 'test');
  await kb.publishRecipeVersion(r._id, admin, 'test');
  const before = await Recipe.findById(r._id).lean();
  const dry3 = await imp.createImport({ pkg: { ...pkg, recipes: [recipe('Lemon Drizzle Cake', { description: 'improved' })], articles: [], tutorials: [] }, userId: admin });
  const done3 = await imp.commitImport(String(dry3._id), { onDuplicate: 'new_version' }, admin, 'test');
  const after = await Recipe.findById(r._id).lean();
  const versions = await RecipeVersion.find({ recipe_id: r._id }).sort({ version_number: 1 }).lean();
  check('new_version creates draft v2', done3.counts.created === 1 && versions.length === 2 && versions[1].status === 'DRAFT' && versions[1].description === 'improved', { counts: done3.counts, versions: versions.map((x) => [x.version_number, x.status]) });
  check('published version still live', after.status === 'PUBLISHED' && String(after.active_version_id) === String(before.active_version_id) && versions[0].status === 'PUBLISHED');

  // 9. Archive removes chunks from retrieval.
  await review.archive('article', art._id, admin, 'test');
  check('archived article has no published chunks', (await KnowledgeChunk.countDocuments({ entity_id: art._id, status: 'PUBLISHED' })) === 0);

  check('import batches persisted', (await KbImportBatch.countDocuments()) === 5);
} catch (err) {
  console.error(err);
  failures += 1;
} finally {
  await mongoose.connection.db?.dropDatabase().catch(() => {});
  await mongoose.disconnect();
  fs.rmSync(process.env.LANCEDB_PATH, { recursive: true, force: true });
}

console.log(failures ? `\n${failures} CHECK(S) FAILED` : '\nALL IMPORT/REVIEW CHECKS PASSED');
process.exit(failures ? 1 : 0);
