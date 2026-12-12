import mongoose from 'mongoose';
import {
  KnowledgeChunk,
  Recipe,
  RecipeVersion,
  TutorialLink,
  BakingKnowledge,
} from '../knowledge/knowledge.model.js';
import {
  embedText,
  normalizeForEmbedding,
  EMBEDDING_DIMENSIONS,
} from '../../providers/embedding.provider.js';
import { searchVectors } from '../../providers/vector.provider.js';

// The chat API requires sign-in, so public and authenticated knowledge may be used as evidence.
// Admin-only and enrolled-only content never is.
const CHAT_VISIBILITY = ['public', 'authenticated'];

const STOP_WORDS = new Set([
  'recipe', 'recipes', 'give', 'me', 'a', 'an', 'the', 'how', 'to', 'make', 'bake',
  'baking', 'for', 'of', 'in', 'is', 'what', 'can', 'i', 'you', 'please',
  'do', 'does', 'did', 'at', 'on', 'it', 'my', 'we', 'with', 'and', 'or', 'by', 'using', 'via',
  'long', 'much', 'many', 'should', 'would', 'tell', 'about', 'want', 'need', 'show',
  'ingredients', 'steps', 'method', 'instructions',
  'making', 'made', 'makes', 'prepare', 'preparing', 'way', 'best', 'easy', 'simple',
]);

export function extractMeaningfulTokens(queryNorm) {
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
      BakingKnowledge.find({ status: 'PUBLISHED', title: allTokensRegex }).limit(5).lean(),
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
    results.push(...(await exactChunkSearch(tokens)));
  }

  return results;
}

// "cookies" -> "cookie", "eggs" -> "egg": lets a query word match a heading in either number.
export function stemToken(t) {
  if (t.length > 4 && t.endsWith('ies')) return t.slice(0, -3);
  if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) return t.slice(0, -1);
  return t;
}

/**
 * Layer 1b: section-heading match inside long documents (PDF books, guides).
 * A section qualifies when its heading names at least half of the query terms
 * (e.g. "lemon cake" -> "Lemon Cake", not the contents page that merely lists it).
 * Ranked by heading hits, then by how often the terms occur in the section text.
 */
async function exactChunkSearch(tokens, limit = 5) {
  const stems = [...new Set(tokens.map(stemToken))].filter((t) => t.length > 1);
  if (stems.length === 0) return [];
  const needed = Math.max(1, Math.ceil(stems.length / 2));

  const docs = await KnowledgeChunk.find({
    entity_type: 'baking_knowledge',
    status: 'PUBLISHED',
    visibility: { $in: CHAT_VISIBILITY },
    'metadata.heading': new RegExp(stems.map(escapeRegex).join('|'), 'i'),
  })
    .select('chunk_id entity_id version_id text metadata')
    .limit(400)
    .lean();

  // Manual headings are "<chapter> — <page topics>"; only the topic part names the section
  // (every chunk of "Element 3: Prepare and produce pastries" would otherwise match "pastry").
  const headings = docs.map((d) => {
    const h = String(d.metadata?.heading || '').toLowerCase();
    const i = h.indexOf(' — ');
    return i >= 0 ? h.slice(i + 3) : h;
  });
  // Rare heading words identify a section better than common ones (inverse document frequency):
  // "velvet" or "scotch" names one or two sections, "cake" or "pastry" names twenty.
  const n = Math.max(1, headings.length);
  const df = Object.fromEntries(stems.map((t) => [t, headings.filter((h) => h.includes(t)).length]));
  const weight = Object.fromEntries(stems.map((t) => [t, Math.log(1 + n / Math.max(1, df[t]))]));
  // A distinctive word ("scotch", "spanakopita") found in only one or two headings identifies
  // the section on its own, even when the question's other words are generic. It must also be rare
  // in the documents' text, measured from the data itself: "better" sits in few headings but in
  // many pages, so it identifies nothing.
  const candidates = stems.filter((t) => t.length >= 4 && df[t] > 0 && df[t] <= 2 && n >= 5);
  const rareInText = new Set();
  if (candidates.length) {
    const base = { entity_type: 'baking_knowledge', status: 'PUBLISHED' };
    const total = await KnowledgeChunk.countDocuments(base);
    for (const t of candidates) {
      const inText = await KnowledgeChunk.countDocuments({ ...base, text: new RegExp(escapeRegex(t), 'i') });
      if (inText <= Math.max(3, total * 0.03)) rareInText.add(t);
    }
  }
  const distinctive = (t) => rareInText.has(t);

  const scored = [];
  docs.forEach((d, i) => {
    const heading = headings[i];
    const hits = stems.filter((t) => heading.includes(t));
    if (hits.length < needed && !hits.some(distinctive)) return;
    const headingScore = hits.reduce((s, t) => s + weight[t], 0);
    const text = d.text.toLowerCase();
    const textHits = stems.reduce((s, t) => s + Math.min(5, text.split(t).length - 1), 0);
    scored.push({ d, headingHits: hits.length, headingScore, textHits });
  });
  scored.sort((a, b) => b.headingScore - a.headingScore || b.textHits - a.textHits);

  return scored.slice(0, limit).map(({ d, headingHits }) => ({
    entity_type: 'baking_knowledge',
    entity_id: d.entity_id,
    version_id: d.version_id,
    chunk_id: d.chunk_id,
    layerScore: 0.9 + headingHits / 100,
  }));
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
      visibility: { $in: CHAT_VISIBILITY },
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
    chunk_id: d.chunk_id,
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
  const hits = await searchVectors(queryVec, { limit, status: 'PUBLISHED', visibility: CHAT_VISIBILITY });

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
async function verifyAuthoritativeEntity(entityType, entityId, expectedVersionId, chunkId = null) {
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
      visibility: { $in: CHAT_VISIBILITY },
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
      visibility: { $in: CHAT_VISIBILITY },
    }).lean();
    return { type: 'tutorial', tutorial, tutorials: [tutorial], chunks };
  }

  if (entityType === 'baking_knowledge') {
    const article = await BakingKnowledge.findOne({ _id: entityId, status: 'PUBLISHED' })
      .select('-content')
      .lean();
    if (!article) return null;
    const base = {
      entity_type: 'baking_knowledge',
      entity_id: article._id,
      status: 'PUBLISHED',
      visibility: { $in: CHAT_VISIBILITY },
    };

    let chunks;
    if (chunkId) {
      // Chunk-level hit: return that section, plus its sibling parts when a long section was split.
      const hit = await KnowledgeChunk.findOne({ ...base, chunk_id: chunkId }).select('-embedding').lean();
      if (!hit) return null;
      const sectionIndex = hit.metadata?.section_index;
      chunks =
        hit.metadata?.part_count > 1 && sectionIndex != null
          ? await KnowledgeChunk.find({ ...base, 'metadata.section_index': sectionIndex })
              .select('-embedding')
              .sort({ 'metadata.part_index': 1 })
              .lean()
          : [hit];
    } else {
      // Document-level hit (e.g. exact title match): the opening sections only, never the whole book.
      chunks = await KnowledgeChunk.find(base)
        .select('-embedding')
        .sort({ 'metadata.section_index': 1, 'metadata.part_index': 1 })
        .limit(3)
        .lean();
    }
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

  // Recipes and tutorials are ranked as whole records; long documents (PDF books, guides)
  // are ranked per section, so the evidence is the matching section, not the start of the book.
  const candidateKey = (item) =>
    item.entity_type === 'baking_knowledge' && item.chunk_id
      ? `chunk:${item.chunk_id}`
      : `${item.entity_type}:${String(item.entity_id)}`;

  const addLayer = (items, weight) => {
    items.forEach((item, idx) => {
      const key = candidateKey(item);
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
  const seenChunkIds = new Set();
  const allTutorials = [];

  for (const [key, score] of rankedKeys) {
    const meta = candidateMeta.get(key);
    const verified = await verifyAuthoritativeEntity(
      meta.entity_type,
      meta.entity_id,
      meta.version_id,
      key.startsWith('chunk:') ? meta.chunk_id : null
    );
    if (!verified) continue; // Reject deleted, unpublished, or outdated

    if (!authoritativeRecords.has(String(meta.entity_id))) {
      authoritativeRecords.set(String(meta.entity_id), verified);
      verifiedList.push(verified);
    }
    for (const c of verified.chunks) {
      if (seenChunkIds.has(c.chunk_id)) continue;
      seenChunkIds.add(c.chunk_id);
      allChunks.push({ ...c, rrfScore: score });
    }
    allTutorials.push(...verified.tutorials);
  }

  // Layer 7: Contradiction detection
  const conflicts = detectContradictions(verifiedList);

  // Products, prices, stock and courses are NOT indexed here: they are read live from MongoDB
  // and selected by meaning in chatbot.evidence.js.

  return {
    chunks: allChunks,
    authoritativeRecords,
    tutorials: allTutorials,
    conflicts,
  };
}
