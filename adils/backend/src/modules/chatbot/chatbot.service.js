import {
  Conversation,
  ChatMessage,
  ChatTrace,
  ChatFeedback,
} from './chatbot.model.js';
import { FIXED_ABSTENTION_MESSAGE } from './chatbot.messages.js';
import { gatherEvidence } from './chatbot.evidence.js';
import { generateWithLocalLlama } from '../../providers/local-llm.provider.js';
import { validateGeneratedAnswer } from './chatbot.validation.js';
import { ApiError } from '../../utils/ApiError.js';

export function scaleRecipeDeterministic(versionDoc, targetYield) {
  const baseYield = Number(versionDoc.yield?.value || 1);
  if (!baseYield || baseYield <= 0 || !targetYield || targetYield <= 0) return null;
  const factor = targetYield / baseYield;
  return {
    recipe_id: String(versionDoc.recipe_id),
    version_id: String(versionDoc._id),
    base_yield: baseYield,
    target_yield: targetYield,
    unit: versionDoc.yield.unit,
    ingredients: (versionDoc.ingredients || []).map((ing) => ({
      name: ing.name,
      base_quantity: ing.quantity ?? null,
      // Unmeasured lines (raw_text only) cannot be scaled; they are passed through unchanged.
      scaled_quantity: ing.quantity != null ? Number((ing.quantity * factor).toFixed(2)) : null,
      raw_text: ing.quantity == null ? ing.raw_text || null : undefined,
      unit: ing.unit,
    })),
  };
}

export async function createConversation(userId, title = 'Baking Chat') {
  return Conversation.create({ user_id: userId, title });
}

export async function getConversationMessages(conversationId, userId) {
  const conv = await Conversation.findOne({ _id: conversationId, user_id: userId }).lean();
  if (!conv) throw new ApiError(404, 'Conversation not found');
  const messages = await ChatMessage.find({ conversation_id: conversationId, user_id: userId })
    .sort({ createdAt: 1 })
    .lean();
  return { conversation: conv, messages };
}

// Stored with each message. Arabic-script text is Urdu; anything else is stored as 'en'
// (Roman Urdu is written in Latin letters, and the model answers in the language it was asked in).
const scriptLanguage = (text) => (/[؀-ۿ]/.test(text) ? 'ur' : 'en');

export async function handleChatMessage({ userId, conversationId, message, requestId }) {
  const startMs = Date.now();
  let conv;

  if (conversationId) {
    conv = await Conversation.findOne({ _id: conversationId, user_id: userId, status: 'ACTIVE' });
    if (!conv) throw new ApiError(404, 'Conversation not found');
  } else {
    conv = await Conversation.create({ user_id: userId, title: message.slice(0, 50) });
  }

  const language = scriptLanguage(message);
  await ChatMessage.create({
    conversation_id: conv._id,
    user_id: userId,
    role: 'user',
    text: message,
    language,
    request_id: requestId,
  });

  // 1. Pick the approved sources whose meaning is closest to the message (no keyword rules).
  const { selected, learning, scores } = await gatherEvidence({
    message,
    userId,
    previousItem: conv.active_baking_context?.item || null,
  });

  // 2. Answer only from those sources; nothing relevant means the fixed abstention.
  const generated = selected.length ? await answerFromEvidence({ message, language, selected, requestId }) : null;
  const answered = Boolean(generated);

  let answer = answered ? generated.answer_markdown : FIXED_ABSTENTION_MESSAGE;
  const citations = answered ? generated.citations : [];
  const tutorialLinks = answered ? generated.tutorial_links : [];

  // Product cards (live prices) for the products the answer actually recommends, so the app can
  // offer "Add to cart". The chatbot itself never writes to the cart.
  const productSource = selected.find((s) => s.kind === 'products');
  const products = answered && productSource
    ? productSource.items
        .filter((p) => (generated.extractive ? generated.quoted_kinds.includes('products') : answer.toLowerCase().includes(String(p.name).toLowerCase())))
        .map(productCard)
    : [];

  // 3. Courses / tutorials closest in meaning: suggested whenever no answer was found.
  const suggestions = learning.items || [];
  if (!answered && suggestions.length) answer = `${answer}\n\n${renderSuggestions(suggestions)}`;

  // Course / tutorial cards (from the backend catalogue) with a link the app opens: every suggestion
  // when nothing answered, otherwise the ones the answer actually recommends.
  const learningSource = selected.find((s) => s.kind === 'learning');
  const courses = !answered
    ? suggestions.map(learningCard)
    : learningSource
      ? learningSource.items
          .filter((c) => (generated.extractive ? generated.quoted_kinds.includes('learning') : answer.toLowerCase().includes(String(c.title).toLowerCase())))
          .map(learningCard)
      : [];

  if (answered) await rememberTopic(conv, selected, language);

  const status = answered ? 'answered' : 'abstained';
  const policyRule = answered ? 'EVIDENCE' : 'R17';
  const intent = selected.map((s) => s.kind).join('+') || 'none';

  const assistantMsg = await ChatMessage.create({
    conversation_id: conv._id,
    user_id: userId,
    role: 'assistant',
    text: answer,
    language,
    intent,
    policy_rule: policyRule,
    status,
    citations,
    tutorial_links: tutorialLinks,
    request_id: requestId,
  });

  await ChatTrace.create({
    request_id: requestId,
    user_id: userId,
    conversation_id: conv._id,
    model: generated?.model,
    retrieved_chunk_ids: selected.flatMap((s) => (s.kind === 'knowledge' ? s.chunks.map((c) => c.chunk_id) : [s.chunk.entity_id])),
    scores: Object.values(scores),
    outcome: answered ? 'answered' : 'ABSTAINED_R17',
    latency_ms: Date.now() - startMs,
    token_usage: generated?.usage,
  });

  return {
    request_id: requestId,
    conversation_id: String(conv._id),
    message_id: String(assistantMsg._id),
    status,
    language,
    policy_rule: policyRule,
    answer,
    citations,
    tutorial_links: tutorialLinks,
    products,
    courses,
    suggestions: answered ? [] : suggestions,
    sources: selected.map((s) => ({ kind: s.kind, similarity: Number(s.score.toFixed(3)) })),
    created_at: assistantMsg.createdAt,
  };
}

function productCard(p) {
  return {
    id: p.id,
    name: p.name,
    price: p.price,
    discount: p.discount,
    final_price: p.final_price,
    in_stock: p.in_stock,
    rating: p.rating,
    category: p.category,
    shop: p.shop,
    has_image: Boolean(p.has_image),
  };
}

function learningCard(c) {
  return {
    kind: c.kind, // 'course' opens the course in the app; 'tutorial' opens its verified URL
    id: c.id,
    title: c.title,
    summary: c.summary ? String(c.summary).slice(0, 140) : '',
    price: c.kind === 'course' ? c.price ?? 0 : null,
    level: c.level || null,
    lessons: c.lessons || 0,
    duration: c.duration || null,
    image: c.image || null,
    url: c.kind === 'tutorial' ? c.url : null,
    provider: c.provider || null,
  };
}

/** Evidence blocks for the model, best source first (the two best knowledge sections at most). */
function evidenceChunksOf(selected) {
  return selected.flatMap((s) => (s.kind === 'knowledge' ? s.chunks.slice(0, 2) : [s.chunk]));
}

/**
 * Grounded generation from the selected sources (local LLM, no system prompt), checked by the
 * evidence validator; a rejected or unavailable model answer falls back to quoting the evidence.
 * Returns null when nothing usable could be produced.
 */
async function answerFromEvidence({ message, language, selected, requestId }) {
  const evidenceChunks = evidenceChunksOf(selected);
  const knowledge = selected.find((s) => s.kind === 'knowledge');
  const learning = selected.find((s) => s.kind === 'learning');
  const allowedTutorials = [
    ...(knowledge?.tutorials || []),
    ...(learning?.items || []).filter((i) => i.kind === 'tutorial').map((i) => ({ _id: i.id, title: i.title, exact_url: i.url })),
  ];

  const extractive = () => buildExtractiveAnswer({ language, selected, evidenceChunks, allowedTutorials });

  if (process.env.LLM_PROVIDER !== 'llama_cpp') return extractive();

  let generated;
  try {
    generated = await generateWithLocalLlama({ userMessage: message, language, evidenceChunks, allowedTutorials });
  } catch (err) {
    throw new ApiError(503, `Local AI model unavailable: ${err.message}`);
  }

  const validation = validateGeneratedAnswer({ generated, evidenceChunks, allowedTutorials });
  if (!validation.valid) {
    console.warn(`[chatbot] ${requestId}: LLM answer rejected (${validation.reason}); quoting the evidence instead`);
    return extractive();
  }
  if (String(generated.answer_markdown).trim() === FIXED_ABSTENTION_MESSAGE) return null;
  return generated;
}

/** Remembers the recipe / book section just answered, for follow-up questions. */
async function rememberTopic(conv, selected, language) {
  const knowledge = selected.find((s) => s.kind === 'knowledge');
  if (!knowledge) return;
  const recipe = Array.from(knowledge.authoritativeRecords.values()).find((r) => r.type === 'recipe');
  if (recipe) {
    conv.active_baking_context = {
      ...conv.active_baking_context,
      item: recipe.recipe.title,
      last_recipe_id: recipe.recipe._id,
      last_version_id: recipe.version._id,
      language,
    };
    await conv.save();
    return;
  }
  const topSection = knowledge.chunks.find((c) => c.entity_type === 'baking_knowledge' && c.metadata?.heading);
  if (topSection) {
    conv.active_baking_context = { ...conv.active_baking_context, item: topSection.metadata.heading, language };
    await conv.save();
  }
}

export async function submitFeedback({ userId, conversation_id, message_id, rating, reason_code, comment }) {
  const conv = await Conversation.findOne({ _id: conversation_id, user_id: userId }).lean();
  if (!conv) throw new ApiError(404, 'Conversation not found');
  return ChatFeedback.create({ user_id: userId, conversation_id, message_id, rating, reason_code, comment });
}

/**
 * Extractive answer (no LLM): quotes the best source verbatim from MongoDB / the retrieved chunks.
 */
const EXTRACTIVE_MARGIN = 0.1;

function buildExtractiveAnswer({ language, selected, evidenceChunks, allowedTutorials }) {
  // Quote every source about as close in meaning as the best one (best first).
  const quotedSources = selected.filter((s) => s.score >= selected[0].score - EXTRACTIVE_MARGIN);
  const doc = quotedSources.find((s) => s.kind === 'knowledge');
  const live = quotedSources.filter((s) => s.kind !== 'knowledge');
  const parts = [];
  if (doc !== quotedSources[0]) parts.push(...live.map((s) => s.chunk.text));

  if (doc) {
    const records = Array.from(doc.authoritativeRecords.values());
    if (doc.conflicts?.length) parts.push(`**Note (Source Conflict Detected):** ${doc.conflicts.join('; ')}`);
    const recipes = records.filter((r) => r.type === 'recipe');
    const tutorials = records.filter((r) => r.type === 'tutorial');
    const articles = records.filter((r) => r.type === 'baking_knowledge');

    if (recipes.length > 0) {
      const { version } = recipes[0];
      parts.push(`**${version.title}** (${version.yield.value} ${version.yield.unit})`);
      if (version.oven?.temperature != null) parts.push(`Oven: ${version.oven.temperature}°${version.oven.unit || 'C'}`);
      if (version.timing?.prep_minutes != null || version.timing?.cook_minutes != null) {
        parts.push(`Timing: Prep ${version.timing.prep_minutes ?? '-'} min, Cook ${version.timing.cook_minutes ?? '-'} min`);
      }
      parts.push('\n**Ingredients:**');
      for (const ing of version.ingredients) {
        parts.push(`- ${ing.name}: ${ing.quantity != null ? `${ing.quantity} ${ing.unit || ''}`.trim() : ing.raw_text || ''}`);
      }
      parts.push('\n**Steps:**');
      for (const st of version.steps) parts.push(`${st.position}. ${st.instruction}`);
    } else if (tutorials.length > 0) {
      const { tutorial } = tutorials[0];
      parts.push(`**${tutorial.title}**`);
      if (tutorial.description) parts.push(tutorial.description);
      if (tutorial.steps?.length) {
        parts.push('\n**Steps:**');
        tutorial.steps.forEach((st, idx) => parts.push(`${idx + 1}. ${st}`));
      }
    } else if (articles.length > 0) {
      // Quote the retrieved sections of the document (best match first), never the whole document.
      for (const c of doc.chunks.filter((c) => c.entity_type === 'baking_knowledge').slice(0, 2)) {
        parts.push(`**${c.title}** (${c.section})`);
        parts.push(String(c.text || '').split('\n').slice(1).join('\n').trim());
      }
    } else {
      for (const c of doc.chunks.slice(0, 3)) parts.push(c.text);
    }
    if (doc === quotedSources[0]) parts.push(...live.map((s) => `\n${s.chunk.text}`));
  }

  const seen = new Set();
  const citations = [];
  const quoted = [...(doc ? doc.chunks.slice(0, 2) : []), ...live.map((s) => s.chunk)];
  for (const c of quoted) {
    const key = `${c.entity_id}|${c.title}`;
    if (seen.has(key)) continue;
    seen.add(key);
    citations.push({ source_id: String(c.entity_id), version_id: String(c.version_id || ''), title: c.title, section: c.section });
  }

  return {
    status: 'answered',
    language,
    answer_markdown: parts.join('\n'),
    citations,
    tutorial_links: allowedTutorials.map((t) => ({ tutorial_id: String(t._id), title: t.title, url: t.exact_url })),
    model: 'extractive-db-v1',
    extractive: true,
    quoted_kinds: quotedSources.map((s) => s.kind),
    usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
  };
}

// Titles only: the app shows each one as a card (image, lessons, price) with a link.
function renderSuggestions(items) {
  const lines = ['**These courses and tutorials can help you:**'];
  for (const s of items) lines.push(`- **${s.title}** (${s.kind})`);
  return lines.join('\n');
}
