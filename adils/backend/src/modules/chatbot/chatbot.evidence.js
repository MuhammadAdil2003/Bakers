/**
 * Evidence selection by meaning: no keyword rules, no intent regexes.
 *
 * The question is embedded once (multilingual MiniLM) and compared with every approved source:
 *   - published knowledge (PDF books, recipes, articles) via hybrid retrieval,
 *   - the live product catalogue (visible products only; prices and stock read live),
 *   - published courses and verified tutorial links,
 *   - the signed-in user's OWN orders, custom cake requests and enrollments (userId-scoped).
 * A source is used when its similarity clears its floor and is close to the best source, so a
 * how-to question does not drag in products and a shopping question does not drag in recipes.
 *
 * Every query here is a fixed, read-only, field-whitelisted function; the message text is never
 * turned into a database query.
 */
import { embedText } from '../../providers/embedding.provider.js';
import { retrieveApprovedEvidence } from './chatbot.retrieval.js';
import { rankProducts } from './sources/catalog.source.js';
import { rankLearning, cosine, vectorFor, courseTitles } from './sources/suggest.source.js';
import { myOrders, myCustomRequests, myEnrollments } from './sources/account.source.js';

const num = (name, fallback) => Number(process.env[name] ?? fallback);
// Similarity floors (cosine, MiniLM paraphrase model: unrelated ≈ 0.0–0.3, related 0.4+).
const FLOOR = {
  knowledge: num('CHAT_KNOWLEDGE_MIN_SIMILARITY', 0.4),
  products: num('CHAT_PRODUCT_MIN_SIMILARITY', 0.4),
  learning: num('CHAT_SUGGEST_MIN_SIMILARITY', 0.3),
  personal: num('CHAT_PERSONAL_MIN_SIMILARITY', 0.4),
  assistant: num('CHAT_ASSISTANT_MIN_SIMILARITY', 0.55),
};
// A source is kept only when it is this close to the best-scoring source.
const SOURCE_MARGIN = num('CHAT_SOURCE_MARGIN', 0.2);
const MAX_PRODUCTS_IN_EVIDENCE = 6;

const money = (n, currency = 'PKR') =>
  n == null ? '-' : `${currency === 'PKR' ? 'Rs.' : currency} ${Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '-');
const words = (s) => String(s || '').replace(/_/g, ' ').toLowerCase();

/**
 * How close the question is to the retrieved knowledge sections:
 *   topic: to a section's heading (recipe / topic name), the knowledge relevance score;
 *   text:  to a section's body, i.e. the question is about baking content at all.
 */
async function scoreKnowledge(questionVector, chunks) {
  let topic = 0;
  let text = 0;
  for (const c of chunks.slice(0, 3)) {
    const stamp = String(c.version_id || '');
    const heading = String(c.metadata?.heading || c.title || '').split(' — ').pop();
    if (heading) topic = Math.max(topic, cosine(questionVector, await vectorFor(`heading:${c.chunk_id}`, stamp, heading)));
    text = Math.max(text, cosine(questionVector, await vectorFor(`chunk:${c.chunk_id}`, stamp, String(c.text || ''))));
  }
  return { topic, text };
}

async function knowledgeSource(message, questionVector, previousItem) {
  const result = await retrieveApprovedEvidence({ query: message });
  const own = result.chunks.length ? await scoreKnowledge(questionVector, result.chunks) : { topic: 0, text: 0 };

  // Follow-up ("how long do I bake it?"): about baking content, but naming no topic of its own.
  // Then the previous topic is added to the search and the result is judged by the combined meaning.
  if (previousItem && own.topic < FLOOR.knowledge && own.text >= FLOOR.knowledge) {
    const query = `${previousItem} ${message}`;
    const withContext = await retrieveApprovedEvidence({ query });
    if (withContext.chunks.length) {
      const ctx = await scoreKnowledge(await embedText(query), withContext.chunks);
      if (ctx.topic >= FLOOR.knowledge) return { kind: 'knowledge', score: ctx.topic, followUp: true, ...withContext };
    }
  }
  return { kind: 'knowledge', score: own.topic, ...result };
}

async function productSource(questionVector) {
  const ranked = await rankProducts(questionVector);
  if (!ranked.length) return { kind: 'products', score: 0, items: [] };
  const best = ranked[0].similarity;
  const items = ranked.filter((p) => p.similarity >= best - 0.25).slice(0, MAX_PRODUCTS_IN_EVIDENCE);
  const lines = items.map((p) => {
    const price = p.discount > 0
      ? `${money(p.final_price)} (was ${money(p.price)}, ${p.discount}% off)`
      : money(p.price);
    return [
      `- ${p.name}: ${price}`,
      p.category,
      p.in_stock ? 'in stock' : 'out of stock',
      p.rating ? `rating ${p.rating}/5 from ${p.reviews} reviews` : null,
      p.shop ? `sold by ${p.shop}` : null,
      p.description ? `"${p.description.slice(0, 160)}"` : null,
    ].filter(Boolean).join(' · ');
  });
  return {
    kind: 'products',
    score: best,
    items,
    chunk: {
      entity_id: 'live:products',
      version_id: '',
      title: 'Shop products (live prices)',
      section: 'MongoDB (live)',
      text: `Products for sale in the shop, with current prices:\n${lines.join('\n')}`,
    },
  };
}

async function learningSource(questionVector) {
  const items = await rankLearning(questionVector);
  if (!items.length) return { kind: 'learning', score: 0, items };
  const lines = items.map((s) =>
    s.kind === 'course'
      ? `- Course "${s.title}"${s.level ? ` (${words(s.level)})` : ''}${s.lessons ? `, ${s.lessons} lessons` : ''}, ${s.price ? money(s.price) : 'free'}${s.summary ? `: ${s.summary.slice(0, 200)}` : ''}`
      : `- Tutorial "${s.title}"${s.provider ? ` by ${s.provider}` : ''}: ${s.url}${s.summary ? ` — ${s.summary.slice(0, 200)}` : ''}`
  );
  return {
    kind: 'learning',
    score: items[0].similarity,
    items,
    chunk: {
      entity_id: 'live:learning',
      version_id: '',
      title: 'Courses and tutorials',
      section: 'MongoDB (live)',
      text: `Baking courses and tutorials available in the app (Courses section):\n${lines.join('\n')}`,
    },
  };
}

/**
 * The user's own records. userId comes from the authenticated request only. Each kind is scored
 * by the meaning of its own rendered text (including "no ... yet" when empty).
 */
async function personalSources(questionVector, userId) {
  const [orders, requests, enrollments, offered] = await Promise.all([
    myOrders(userId, { limit: 5 }),
    myCustomRequests(userId, { limit: 5 }),
    myEnrollments(userId, { limit: 10 }),
    courseTitles(),
  ]);
  const offeredText = offered.length ? `\nCourses offered in the app: ${offered.join(', ')}.` : '';
  const blocks = [
    {
      id: 'live:my_orders',
      title: 'Your orders',
      text: orders.length
        ? `My orders (most recent first):\n${orders.map((o) => `- Order #${o.order_ref} placed ${day(o.placed_at)}: status ${words(o.status)}, payment ${words(o.payment_status)}, total ${money(o.total, o.currency)}${o.items.length ? `, items: ${o.items.map((i) => `${i.title} x${i.quantity}`).join(', ')}` : ''}`).join('\n')}`
        : 'My orders: I have not placed any orders yet.',
    },
    {
      id: 'live:my_custom_requests',
      title: 'Your custom cake requests',
      text: requests.length
        ? `My custom cake requests:\n${requests.map((r) => `- Request #${r.request_ref}: ${r.flavor}${r.size ? `, ${r.size}` : ''}${r.event_date ? `, for ${day(r.event_date)}` : ''}, status ${words(r.status)}${r.quoted_price != null ? `, quoted ${money(r.quoted_price)}` : ''}`).join('\n')}`
        : 'My custom cake requests: I have not requested any custom cakes yet.',
    },
    {
      id: 'live:my_enrollments',
      title: 'Your course enrollments',
      text: (enrollments.length
        ? `My course enrollments:\n${enrollments.map((e) => `- ${e.course}: ${e.completed ? 'completed' : `${e.progress}% complete`}, payment ${words(e.payment_status)}`).join('\n')}`
        : 'My course enrollments: I am not enrolled in any course yet.') + offeredText,
    },
  ];
  const out = [];
  for (const b of blocks) {
    const v = await embedText(b.text);
    out.push({
      kind: 'personal',
      score: cosine(questionVector, v),
      chunk: { entity_id: b.id, version_id: '', title: b.title, section: 'MongoDB (your account)', text: b.text },
    });
  }
  return out;
}

const ASSISTANT_EXEMPLARS = [
  'hi',
  'hello',
  'hey',
  'good morning',
  'assalam o alaikum',
  'how are you',
  'who are you',
  'tell me about yourself',
  'what can you do',
  'how can you help me',
  'aap kya kar sakte ho',
];

const ASSISTANT_PROFILE_TEXT = [
  'Assistant profile: Smart Baking AI (BakeHouse assistant).',
  'What I can help you with:',
  '- Baking recipes, ingredients, measurements, oven temperatures, and step-by-step instructions.',
  '- Live shop products, cake prices, discounts, and stock availability.',
  '- Baking courses and video tutorials.',
  '- Checking your own orders, custom cake requests, and course enrollments.',
].join('\n');

/** Conversational fallback for greetings and capability questions when no domain source matches. */
async function assistantSource(questionVector) {
  let score = 0;
  for (let i = 0; i < ASSISTANT_EXEMPLARS.length; i += 1) {
    const vec = await vectorFor(`assistant:ex:${i}`, 'v1', ASSISTANT_EXEMPLARS[i]);
    score = Math.max(score, cosine(questionVector, vec));
  }
  return {
    kind: 'assistant',
    score,
    chunk: {
      entity_id: 'live:assistant',
      version_id: '',
      title: 'Smart Baking AI',
      section: 'Assistant Overview',
      text: ASSISTANT_PROFILE_TEXT,
    },
  };
}

/**
 * Returns the sources relevant to the message, best first, plus all learning items
 * (used as suggestions when nothing answers).
 */
export async function gatherEvidence({ message, userId, previousItem = null }) {
  const questionVector = await embedText(message);
  const [knowledge, products, learning, personal, assistant] = await Promise.all([
    knowledgeSource(message, questionVector, previousItem),
    productSource(questionVector),
    learningSource(questionVector),
    personalSources(questionVector, userId),
    assistantSource(questionVector),
  ]);

  const domainCandidates = [knowledge, products, learning, ...personal].filter((s) => s.score >= FLOOR[s.kind]);
  const candidates = domainCandidates.length
    ? domainCandidates
    : assistant.score >= FLOOR.assistant
      ? [assistant]
      : [];
  const best = Math.max(0, ...candidates.map((s) => s.score));
  const selected = candidates
    .filter((s) => s.score >= best - SOURCE_MARGIN)
    .sort((a, b) => b.score - a.score);

  return {
    selected,
    learning,
    scores: {
      knowledge: Number(knowledge.score.toFixed(3)),
      products: Number(products.score.toFixed(3)),
      learning: Number(learning.score.toFixed(3)),
      assistant: Number(assistant.score.toFixed(3)),
      ...Object.fromEntries(personal.map((p) => [p.chunk.entity_id, Number(p.score.toFixed(3))])),
    },
  };
}
