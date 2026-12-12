/**
 * Learning suggestions by meaning, not keywords.
 *
 * When the knowledge base has no direct answer, the question is compared (multilingual MiniLM
 * embeddings, cosine similarity) with every published course and verified tutorial link, and the
 * closest ones are suggested. Read-only; only published records; fields are whitelisted.
 */
import { Course } from '../../courses/course.model.js';
import { TutorialLink } from '../../knowledge/knowledge.model.js';
import { embedText } from '../../../providers/embedding.provider.js';

// Similarity a suggestion must reach to be shown at all (MiniLM paraphrase scores: unrelated ~0.1, related 0.3+).
const MIN_SIMILARITY = Number(process.env.CHAT_SUGGEST_MIN_SIMILARITY || 0.3);
const MAX_SUGGESTIONS = 3;

// Embeddings of the catalogue, recomputed only when a record changes.
const cache = new Map(); // key -> { stamp, vector }

function cosine(a, b) {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

async function vectorFor(key, stamp, text) {
  const hit = cache.get(key);
  if (hit && hit.stamp === stamp) return hit.vector;
  const vector = await embedText(text);
  cache.set(key, { stamp, vector });
  return vector;
}

async function catalogue() {
  const [courses, tutorials] = await Promise.all([
    Course.find({ isPublished: { $ne: false } })
      .select('title description category level duration price image thumbnail lessons.title updatedAt')
      .limit(200)
      .lean(),
    TutorialLink.find({ status: 'PUBLISHED', access_level: { $in: ['public', 'authenticated'] } })
      .select('title description category provider exact_url updatedAt')
      .limit(200)
      .lean(),
  ]);
  return [
    ...courses.map((c) => ({
      kind: 'course',
      id: String(c._id),
      title: c.title,
      summary: c.description || '',
      price: c.price ?? 0,
      level: c.level || null,
      lessons: (c.lessons || []).length,
      duration: c.duration || null,
      category: c.category || null,
      // Only web images are passed to the chat card (embedded base64 would bloat the response).
      image: [c.image, c.thumbnail].find((u) => typeof u === 'string' && /^https?:\/\//.test(u)) || null,
      stamp: String(c.updatedAt || ''),
      text: [`Baking course: ${c.title}`, c.category, c.description].filter(Boolean).join('. '),
    })),
    ...tutorials.map((t) => ({
      kind: 'tutorial',
      id: String(t._id),
      title: t.title,
      summary: t.description || '',
      url: t.exact_url,
      provider: t.provider || null,
      stamp: String(t.updatedAt || ''),
      text: [`Baking tutorial: ${t.title}`, t.category, t.description].filter(Boolean).join('. '),
    })),
  ];
}

/** Scores every published course / tutorial against an already-embedded question. */
export async function rankLearning(questionVector) {
  const items = await catalogue();
  if (!items.length) return [];
  const scored = [];
  for (const item of items) {
    const v = await vectorFor(`${item.kind}:${item.id}`, item.stamp, item.text);
    scored.push({ ...item, similarity: cosine(questionVector, v) });
  }
  const best = Math.max(...scored.map((x) => x.similarity));
  return scored
    // Absolute floor, and close to the best match (a clear winner is not padded with weak extras).
    .filter((x) => x.similarity >= MIN_SIMILARITY && x.similarity >= best - 0.2)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, MAX_SUGGESTIONS)
    .map(({ text, stamp, ...rest }) => ({ ...rest, similarity: Number(rest.similarity.toFixed(3)) }));
}

/** Returns up to 3 courses / tutorials whose meaning is close to the question. */
export async function suggestLearning(question) {
  return rankLearning(await embedText(question));
}

export { cosine, vectorFor };

/** Titles of all published courses (read-only), e.g. to tell a user what they could enrol in. */
export async function courseTitles() {
  return (await catalogue()).filter((i) => i.kind === 'course').map((i) => i.title);
}
