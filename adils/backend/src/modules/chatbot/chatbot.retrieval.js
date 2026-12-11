import mongoose from 'mongoose';
import {
  KnowledgeChunk,
  Recipe,
  RecipeVersion,
  TutorialLink,
  BakingKnowledge,
} from '../knowledge/knowledge.model.js';
import { Product } from '../products/product.model.js';
import { Course } from '../courses/course.model.js';
import {
  embedText,
  normalizeForEmbedding,
  EMBEDDING_DIMENSIONS,
} from '../../providers/embedding.provider.js';
import { searchVectors } from '../../providers/vector.provider.js';

const STOP_WORDS = new Set([
  'recipe', 'give', 'me', 'a', 'an', 'the', 'how', 'to', 'make', 'bake',
  'baking', 'for', 'of', 'in', 'is', 'what', 'can', 'i', 'you', 'please',
]);

function extractMeaningfulTokens(queryNorm) {
  return queryNorm
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Layer 1: Exact structured MongoDB retrieval
 * Searches Recipes (title, slug, _id), TutorialLinks (title), BakingKnowledge (title)
 */
async function exactStructuredSearch(queryNorm) {
  const results = [];
  const clean = queryNorm.trim();
  const tokens = extractMeaningfulTokens(clean);

  // Check if query contains a valid ObjectId
  if (mongoose.Types.ObjectId.isValid(clean)) {
    const r = await Recipe.findOne({ _id: clean, status: 'PUBLISHED' }).lean();
    if (r) results.push({ entity_type: 'recipe', entity_id: r._id, version_id: r.active_version_id, layerScore: 1.0 });
  }

  // Exact title / slug match (case-insensitive)
  const titleRegex = new RegExp(`^${escapeRegex(clean)}$`, 'i');
  const [exactRecipes, exactTutorials, exactArticles] = await Promise.all([
    Recipe.find({ status: 'PUBLISHED', $or: [{ title: titleRegex }, { slug: clean.toLowerCase() }] }).lean(),
    TutorialLink.find({ status: 'PUBLISHED', title: titleRegex }).lean(),
    BakingKnowledge.find({ status: 'PUBLISHED', title: titleRegex }).lean(),
  ]);

  for (const r of exactRecipes) {
    if (r.active_version_id) {
      results.push({ entity_type: 'recipe', entity_id: r._id, version_id: r.active_version_id, layerScore: 1.0 });
    }
  }
  for (const t of exactTutorials) {
    results.push({ entity_type: 'tutorial', entity_id: t._id, version_id: t._id, layerScore: 1.0 });
  }
  for (const a of exactArticles) {
    results.push({ entity_type: 'baking_knowledge', entity_id: a._id, version_id: a._id, layerScore: 1.0 });
  }

  // Also check if all meaningful tokens appear in title
  if (results.length === 0 && tokens.length > 0) {
    const tokenPattern = tokens.map((t) => `(?=.*${escapeRegex(t)})`).join('');
    const allTokensRegex = new RegExp(tokenPattern, 'i');
    const [rMatches, tMatches, aMatches] = await Promise.all([
      Recipe.find({ status: 'PUBLISHED', title: allTokensRegex }).limit(5).lean(),
      TutorialLink.find({ status: 'PUBLISHED', title: allTokensRegex }).limit(5).lean(),
      BakingKnowledge.find({ status: 'PUBLISHED', $or: [{ title: allTokensRegex }, { content: allTokensRegex }] }).limit(5).lean(),
    ]);
    for (const r of rMatches) {
      if (r.active_version_id) {
        results.push({ entity_type: 'recipe', entity_id: r._id, version_id: r.active_version_id, layerScore: 0.9 });
      }
    }
    for (const t of tMatches) {
      results.push({ entity_type: 'tutorial', entity_id: t._id, version_id: t._id, layerScore: 0.9 });
    }
    for (const a of aMatches) {
      results.push({ entity_type: 'baking_knowledge', entity_id: a._id, version_id: a._id, layerScore: 0.9 });
    }
  }

  return results;
}

/**
 * Layer 2: Normalized keyword and alias retrieval
 */
async function aliasAndKeywordSearch(queryNorm) {
  const tokens = extractMeaningfulTokens(queryNorm);
  if (tokens.length === 0) return [];

  const tokenRegexes = tokens.map((t) => new RegExp(escapeRegex(t), 'i'));
  const [aliasRecipes, ingredientVersions] = await Promise.all([
    Recipe.find({
      status: 'PUBLISHED',
      alternate_names: { $in: tokenRegexes },
    })
      .limit(10)
      .lean(),
    RecipeVersion.find({
      status: 'PUBLISHED',
      'ingredients.name': { $in: tokenRegexes },
    })
      .limit(10)
      .lean(),
  ]);

  const results = [];
  for (const r of aliasRecipes) {
    if (r.active_version_id) {
      results.push({ entity_type: 'recipe', entity_id: r._id, version_id: r.active_version_id, layerScore: 0.8 });
    }
  }
  for (const v of ingredientVersions) {
    results.push({ entity_type: 'recipe', entity_id: v.recipe_id, version_id: v._id, layerScore: 0.7 });
  }
  return results;
}

/**
 * Layer 3: MongoDB full-text retrieval
 */
async function fullTextSearchMongo(queryNorm, limit = 20) {
  const meaningful = extractMeaningfulTokens(queryNorm).join(' ');
  if (!meaningful) return [];

  const docs = await KnowledgeChunk.find(
    {
      status: 'PUBLISHED',
      visibility: 'public',
      $text: { $search: meaningful },
    },
    { score: { $meta: 'textScore' } }
  )
    .sort({ score: { $meta: 'textScore' } })
    .limit(limit)
    .lean();

  return docs.map((d) => ({
    entity_type: d.entity_type,
    entity_id: d.entity_id,
    version_id: d.version_id,
    chunk: d,
    layerScore: d.score || 0.5,
  }));
}

/**
 * Layer 4: LanceDB semantic retrieval
 */
async function semanticSearchLance(queryVec, limit = 20) {
  if (!Array.isArray(queryVec) || queryVec.length !== EMBEDDING_DIMENSIONS) {
    throw new Error(`Invalid query embedding dimensions: expected ${EMBEDDING_DIMENSIONS}`);
  }
  const MIN_SIMILARITY = Number(process.env.MIN_VECTOR_SCORE || 0.42);
  const hits = await searchVectors(queryVec, { limit, status: 'PUBLISHED', visibility: 'public' });

  return hits
    .filter((h) => h.vectorScore >= MIN_SIMILARITY)
    .map((h) => ({
      entity_type: h.entity_type,
      entity_id: h.entity_id,
      version_id: h.version_id,
      chunk_id: h.chunk_id,
      layerScore: h.vectorScore,
    }));
}

/**
 * Layer 6: Authoritative MongoDB verification
 */
async function verifyAuthoritativeEntity(entityType, entityId, expectedVersionId) {
  if (entityType === 'recipe') {
    const recipe = await Recipe.findOne({ _id: entityId, status: 'PUBLISHED' }).lean();
    if (!recipe || !recipe.active_version_id) return null;
    if (expectedVersionId && String(recipe.active_version_id) !== String(expectedVersionId)) {
      return null; // Reject outdated version
    }
    const version = await RecipeVersion.findOne({
      _id: recipe.active_version_id,
      status: 'PUBLISHED',
    }).lean();
    if (!version) return null;

    let tutorials = [];
    if (version.tutorial_ids?.length) {
      tutorials = await TutorialLink.find({
        _id: { $in: version.tutorial_ids },
        status: 'PUBLISHED',
      }).lean();
    }
    const chunks = await KnowledgeChunk.find({
      entity_type: 'recipe',
      entity_id: recipe._id,
      version_id: version._id,
      status: 'PUBLISHED',
      visibility: 'public',
    }).lean();

    return { type: 'recipe', recipe, version, tutorials, chunks };
  }

  if (entityType === 'tutorial') {
    const tutorial = await TutorialLink.findOne({ _id: entityId, status: 'PUBLISHED' }).lean();
    if (!tutorial) return null;
    const chunks = await KnowledgeChunk.find({
      entity_type: 'tutorial',
      entity_id: tutorial._id,
      status: 'PUBLISHED',
      visibility: 'public',
    }).lean();
    return { type: 'tutorial', tutorial, tutorials: [tutorial], chunks };
  }

  if (entityType === 'baking_knowledge') {
    const article = await BakingKnowledge.findOne({ _id: entityId, status: 'PUBLISHED' }).lean();
    if (!article) return null;
    const chunks = await KnowledgeChunk.find({
      entity_type: 'baking_knowledge',
      entity_id: article._id,
      status: 'PUBLISHED',
      visibility: 'public',
    }).lean();
    return { type: 'baking_knowledge', article, tutorials: [], chunks };
  }

  return null;
}

/**
 * Layer 7: Contradiction detection across verified recipe records
 */
function detectContradictions(verifiedRecords) {
  const recipes = verifiedRecords.filter((r) => r.type === 'recipe');
  if (recipes.length < 2) return [];

  const conflicts = [];
  const temps = recipes
    .filter((r) => r.version.oven?.temperature != null)
    .map((r) => ({
      title: r.version.title,
      temp: `${r.version.oven.temperature}°${r.version.oven.unit || 'C'}`,
    }));

  const uniqueTemps = new Set(temps.map((t) => t.temp));
  if (uniqueTemps.size > 1 && recipes[0].version.title.toLowerCase() === recipes[1].version.title.toLowerCase()) {
    conflicts.push(`Conflicting oven temperatures found: ${temps.map((t) => `${t.title}: ${t.temp}`).join(' vs ')}`);
  }
  return conflicts;
}

/**
 * Multi-Layer Hybrid Retrieval (Layers 1-7)
 */
export async function retrieveApprovedEvidence({ query, topK = 5 }) {
  const queryNorm = normalizeForEmbedding(query);
  const queryVec = await embedText(query);

  const [l1Exact, l2Alias, l3FullText, l4Semantic] = await Promise.all([
    exactStructuredSearch(queryNorm),
    aliasAndKeywordSearch(queryNorm),
    fullTextSearchMongo(queryNorm, 20),
    semanticSearchLance(queryVec, 20),
  ]);

  // Layer 5: Reciprocal Rank Fusion (RRF) with Exact-Match Priority
  const rrfScores = new Map();
  const candidateMeta = new Map();
  const k = 60;

  const addLayer = (items, weight) => {
    items.forEach((item, idx) => {
      const key = `${item.entity_type}:${String(item.entity_id)}`;
      if (!candidateMeta.has(key)) {
        candidateMeta.set(key, item);
      }
      rrfScores.set(key, (rrfScores.get(key) || 0) + weight / (k + idx + 1));
    });
  };

  addLayer(l1Exact, 3.0);    // Exact structured match has highest priority
  addLayer(l2Alias, 2.0);    // Normalized keyword/alias
  addLayer(l3FullText, 1.5); // MongoDB $text
  addLayer(l4Semantic, 1.0); // LanceDB semantic

  const rankedKeys = Array.from(rrfScores.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, topK);

  // Layer 6: Authoritative MongoDB verification
  const authoritativeRecords = new Map();
  const verifiedList = [];
  const allChunks = [];
  const allTutorials = [];

  for (const [key, score] of rankedKeys) {
    const meta = candidateMeta.get(key);
    const verified = await verifyAuthoritativeEntity(meta.entity_type, meta.entity_id, meta.version_id);
    if (!verified) continue; // Reject deleted, unpublished, or outdated

    authoritativeRecords.set(String(meta.entity_id), verified);
    verifiedList.push(verified);
    for (const c of verified.chunks) {
      allChunks.push({ ...c, rrfScore: score });
    }
    allTutorials.push(...verified.tutorials);
  }

  // Layer 7: Contradiction detection
  const conflicts = detectContradictions(verifiedList);

  // Also include matching MongoDB Products & Courses as live RAG evidence
  const tokens = extractMeaningfulTokens(queryNorm);
  if (tokens.length > 0) {
    const tokenRegex = new RegExp(tokens.map(escapeRegex).join('|'), 'i');
    const [products, courses] = await Promise.all([
      Product.find({ isActive: { $ne: false }, $or: [{ name: tokenRegex }, { category: tokenRegex }, { description: tokenRegex }] })
        .select('name price category description')
        .limit(5)
        .lean(),
      Course.find({ isPublished: { $ne: false }, $or: [{ title: tokenRegex }, { description: tokenRegex }] })
        .select('title price level description')
        .limit(5)
        .lean(),
    ]);

    if (products.length > 0) {
      allChunks.unshift({
        chunk_id: 'live:products',
        entity_type: 'product',
        entity_id: products[0]._id,
        version_id: products[0]._id,
        title: 'Store Cakes & Products',
        section: 'Catalog',
        text: products.map((p) => `${p.name} - Rs. ${p.price}${p.description ? `: ${p.description}` : ''}`).join('\n'),
        rrfScore: 1.0,
      });
    }
    if (courses.length > 0) {
      allChunks.unshift({
        chunk_id: 'live:courses',
        entity_type: 'course',
        entity_id: courses[0]._id,
        version_id: courses[0]._id,
        title: 'Baking Courses',
        section: 'Courses',
        text: courses.map((c) => `${c.title} - Rs. ${c.price || 0}${c.level ? ` (${c.level})` : ''}`).join('\n'),
        rrfScore: 1.0,
      });
    }
  }

  return {
    chunks: allChunks,
    authoritativeRecords,
    tutorials: allTutorials,
    conflicts,
  };
}
