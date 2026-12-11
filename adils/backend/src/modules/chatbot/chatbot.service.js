import {
  Conversation,
  ChatMessage,
  ChatTrace,
  ChatFeedback,
  PolicyEvent,
} from './chatbot.model.js';
import {
  evaluatePolicy,
  FIXED_ABSTENTION_MESSAGE,
} from './chatbot.policy.js';
import { Recipe, BakingKnowledge } from '../knowledge/knowledge.model.js';
import { Product } from '../products/product.model.js';
import { Course } from '../courses/course.model.js';
import { retrieveApprovedEvidence } from './chatbot.retrieval.js';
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
      base_quantity: ing.quantity,
      scaled_quantity: Number((ing.quantity * factor).toFixed(2)),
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

export async function handleChatMessage({ userId, conversationId, message, requestId }) {
  const startMs = Date.now();
  let conv;

  if (conversationId) {
    conv = await Conversation.findOne({ _id: conversationId, user_id: userId, status: 'ACTIVE' });
    if (!conv) throw new ApiError(404, 'Conversation not found');
  } else {
    conv = await Conversation.create({ user_id: userId, title: message.slice(0, 50) });
  }

  const hasActiveBakingContext = Boolean(
    conv.active_baking_context?.last_recipe_id || conv.active_baking_context?.item
  );

  const policy = evaluatePolicy({ message, hasActiveBakingContext });

  await PolicyEvent.create({
    request_id: requestId,
    user_id: userId,
    rule_id: policy.rule_id,
    outcome: policy.action,
  });

  // Save user message
  await ChatMessage.create({
    conversation_id: conv._id,
    user_id: userId,
    role: 'user',
    text: message,
    language: policy.language,
    intent: policy.intent,
    policy_rule: policy.rule_id,
    request_id: requestId,
  });

  // Direct reply, rejection (R18/R20), or medical refusal (R21) without calling Grok
  if (['DIRECT_REPLY', 'REJECT', 'MEDICAL_REFUSAL'].includes(policy.action)) {
    const assistantMsg = await ChatMessage.create({
      conversation_id: conv._id,
      user_id: userId,
      role: 'assistant',
      text: policy.reply,
      language: policy.language,
      intent: policy.intent,
      policy_rule: policy.rule_id,
      status: policy.status,
      request_id: requestId,
    });

    await ChatTrace.create({
      request_id: requestId,
      user_id: userId,
      conversation_id: conv._id,
      outcome: policy.action,
      latency_ms: Date.now() - startMs,
    });

    return {
      request_id: requestId,
      conversation_id: String(conv._id),
      message_id: String(assistantMsg._id),
      status: policy.status,
      language: policy.language,
      policy_rule: policy.rule_id,
      answer: policy.reply,
      citations: [],
      tutorial_links: [],
      created_at: assistantMsg.createdAt,
    };
  }

  // Dynamic MongoDB lookup for Courses
  if (/\b(course|courses|class|classes|learn|training)\b/i.test(message)) {
    const courses = await Course.find({ isPublished: { $ne: false } })
      .select('title price level duration description')
      .limit(15)
      .lean();
    const lines = courses.length
      ? ['Available Baking Courses:', ...courses.map((c) => `• ${c.title}${c.price != null ? ` — Rs. ${c.price}` : ''}${c.level ? ` (${c.level})` : ''}`)]
      : [FIXED_ABSTENTION_MESSAGE];
    const reply = lines.join('\n');
    const assistantMsg = await ChatMessage.create({
      conversation_id: conv._id,
      user_id: userId,
      role: 'assistant',
      text: reply,
      language: policy.language,
      intent: 'courses_lookup',
      policy_rule: 'R8',
      status: courses.length ? 'answered' : 'abstained',
      request_id: requestId,
    });
    return {
      request_id: requestId,
      conversation_id: String(conv._id),
      message_id: String(assistantMsg._id),
      status: assistantMsg.status,
      language: policy.language,
      policy_rule: 'R8',
      answer: reply,
      citations: [],
      tutorial_links: [],
      created_at: assistantMsg.createdAt,
    };
  }

  // Dynamic MongoDB lookup for Cake Prices / Products
  if (/\b(price|prices|cost|rate|rates|buy|order|menu)\b/i.test(message)) {
    const products = await Product.find({ isActive: { $ne: false } })
      .select('name price category description')
      .limit(20)
      .lean();
    const lines = products.length
      ? ['Available Cakes & Prices:', ...products.map((p) => `• ${p.name}${p.price != null ? ` — Rs. ${p.price}` : ''}`)]
      : [FIXED_ABSTENTION_MESSAGE];
    const reply = lines.join('\n');
    const assistantMsg = await ChatMessage.create({
      conversation_id: conv._id,
      user_id: userId,
      role: 'assistant',
      text: reply,
      language: policy.language,
      intent: 'product_price_lookup',
      policy_rule: 'R3',
      status: products.length ? 'answered' : 'abstained',
      request_id: requestId,
    });
    return {
      request_id: requestId,
      conversation_id: String(conv._id),
      message_id: String(assistantMsg._id),
      status: assistantMsg.status,
      language: policy.language,
      policy_rule: 'R3',
      answer: reply,
      citations: [],
      tutorial_links: [],
      created_at: assistantMsg.createdAt,
    };
  }

  // Handle "which recipes do you have / list recipes" directly from MongoDB
  if (/(which|what|list|show|all)\s+.*(recipes|recpies|cakes|baking)/i.test(message) && /(have|available|currently|currennlty|list|show|info)/i.test(message)) {
    const [pubRecipes, pubArticles] = await Promise.all([
      Recipe.find({ status: 'PUBLISHED' }).select('title category_id language').limit(25).lean(),
      BakingKnowledge.find({ status: 'PUBLISHED' }).select('title').limit(15).lean(),
    ]);
    const lines = [];
    if (pubRecipes.length > 0) {
      lines.push('**Available Recipes:**');
      pubRecipes.forEach((r) => lines.push(`- ${r.title} (${r.category_id})`));
    }
    if (pubArticles.length > 0) {
      lines.push('\n**Available Baking Guides & Books:**');
      pubArticles.forEach((a) => lines.push(`- ${a.title}`));
    }
    const listReply = lines.length > 0 ? lines.join('\n') : FIXED_ABSTENTION_MESSAGE;
    const assistantMsg = await ChatMessage.create({
      conversation_id: conv._id,
      user_id: userId,
      role: 'assistant',
      text: listReply,
      language: policy.language,
      intent: 'list_recipes',
      policy_rule: 'R3',
      status: lines.length > 0 ? 'answered' : 'abstained',
      request_id: requestId,
    });
    return {
      request_id: requestId,
      conversation_id: String(conv._id),
      message_id: String(assistantMsg._id),
      status: assistantMsg.status,
      language: policy.language,
      policy_rule: 'R3',
      answer: listReply,
      citations: [],
      tutorial_links: [],
      created_at: assistantMsg.createdAt,
    };
  }

  // Hybrid retrieval over PUBLISHED knowledge
  const retrievalQuery =
    policy.useConversationContext && conv.active_baking_context?.item
      ? `${conv.active_baking_context.item} ${message}`
      : message;

  const { chunks, authoritativeRecords, tutorials, conflicts } = await retrieveApprovedEvidence({
    query: retrievalQuery,
    language: policy.language,
  });

  // R17: Abstain if no approved evidence found
  if (chunks.length === 0 && authoritativeRecords.size === 0) {
    const assistantMsg = await ChatMessage.create({
      conversation_id: conv._id,
      user_id: userId,
      role: 'assistant',
      text: FIXED_ABSTENTION_MESSAGE,
      language: policy.language,
      intent: policy.intent,
      policy_rule: 'R17',
      status: 'abstained',
      request_id: requestId,
    });

    await ChatTrace.create({
      request_id: requestId,
      user_id: userId,
      conversation_id: conv._id,
      outcome: 'ABSTAINED_R17',
      latency_ms: Date.now() - startMs,
    });

    return {
      request_id: requestId,
      conversation_id: String(conv._id),
      message_id: String(assistantMsg._id),
      status: 'abstained',
      language: policy.language,
      policy_rule: 'R17',
      answer: FIXED_ABSTENTION_MESSAGE,
      citations: [],
      tutorial_links: [],
      created_at: assistantMsg.createdAt,
    };
  }

  const authoritativeRecipes = Array.from(authoritativeRecords.values()).filter((r) => r.type === 'recipe');
  let calculatorResult = null;
  if (policy.rule_id === 'R6' && authoritativeRecipes.length > 0) {
    const numMatch = message.match(/(\d+(?:\.\d+)?)/);
    if (numMatch) {
      calculatorResult = scaleRecipeDeterministic(authoritativeRecipes[0].version, Number(numMatch[1]));
    }
  }

  let generated;
  if (process.env.LLM_PROVIDER === 'llama_cpp') {
    try {
      generated = await generateWithLocalLlama({
        userMessage: message,
        language: policy.language,
        evidenceChunks: chunks,
        allowedTutorials: tutorials,
        calculatorResult,
      });
    } catch (err) {
      throw new ApiError(503, `Local AI model unavailable: ${err.message}`);
    }

    const validation = validateGeneratedAnswer({
      generated,
      evidenceChunks: chunks,
      allowedTutorials: tutorials,
      calculatorResult,
    });

    if (!validation.valid) {
      generated = buildExtractiveAnswer({
        language: policy.language,
        policyDecision: policy,
        evidenceChunks: chunks,
        authoritativeRecords: Array.from(authoritativeRecords.values()),
        allowedTutorials: tutorials,
        calculatorResult,
        conflicts,
      });
    }
  } else {
    generated = buildExtractiveAnswer({
      language: policy.language,
      policyDecision: policy,
      evidenceChunks: chunks,
      authoritativeRecords: Array.from(authoritativeRecords.values()),
      allowedTutorials: tutorials,
      calculatorResult,
      conflicts,
    });
  }

  // Update conversation baking context
  if (authoritativeRecipes.length > 0) {
    const { recipe, version } = authoritativeRecipes[0];
    conv.active_baking_context = {
      ...conv.active_baking_context,
      item: recipe.title,
      last_recipe_id: recipe._id,
      last_version_id: version._id,
      language: policy.language,
    };
    await conv.save();
  }

  const assistantMsg = await ChatMessage.create({
    conversation_id: conv._id,
    user_id: userId,
    role: 'assistant',
    text: generated.answer_markdown,
    language: generated.language,
    intent: generated.intent,
    policy_rule: policy.rule_id,
    status: generated.status,
    citations: generated.citations,
    tutorial_links: generated.tutorial_links,
    request_id: requestId,
  });

  await ChatTrace.create({
    request_id: requestId,
    user_id: userId,
    conversation_id: conv._id,
    model: generated.model,
    retrieved_chunk_ids: chunks.map((c) => c.chunk_id),
    scores: chunks.map((c) => c.rrfScore),
    outcome: generated.status,
    latency_ms: Date.now() - startMs,
    token_usage: generated.usage,
  });

  return {
    request_id: requestId,
    conversation_id: String(conv._id),
    message_id: String(assistantMsg._id),
    status: generated.status,
    language: generated.language,
    policy_rule: policy.rule_id,
    answer: generated.answer_markdown,
    citations: generated.citations,
    tutorial_links: generated.tutorial_links,
    created_at: assistantMsg.createdAt,
  };
}

export async function submitFeedback({ userId, conversation_id, message_id, rating, reason_code, comment }) {
  const conv = await Conversation.findOne({ _id: conversation_id, user_id: userId }).lean();
  if (!conv) throw new ApiError(404, 'Conversation not found');
  return ChatFeedback.create({ user_id: userId, conversation_id, message_id, rating, reason_code, comment });
}

/**
 * Layer 8: Extractive answer construction (no LLM, no system prompt).
 * Constructs response strictly from verified MongoDB fields and retrieved chunks.
 */
function buildExtractiveAnswer({
  language,
  policyDecision,
  evidenceChunks,
  authoritativeRecords,
  allowedTutorials,
  calculatorResult,
  conflicts = [],
}) {
  const parts = [];
  if (policyDecision.mixedDisclaimer) {
    parts.push(policyDecision.mixedDisclaimer);
  }
  if (conflicts.length > 0) {
    parts.push(`**Note (Source Conflict Detected):** ${conflicts.join('; ')}`);
  }

  const recipes = authoritativeRecords.filter((r) => r.type === 'recipe');
  const tutorials = authoritativeRecords.filter((r) => r.type === 'tutorial');
  const articles = authoritativeRecords.filter((r) => r.type === 'baking_knowledge');

  if (calculatorResult) {
    parts.push(`**Scaled Recipe (${calculatorResult.target_yield} ${calculatorResult.unit})**:`);
    for (const ing of calculatorResult.ingredients) {
      parts.push(`- ${ing.name}: ${ing.scaled_quantity} ${ing.unit}`);
    }
  } else if (recipes.length > 0) {
    const { version } = recipes[0];
    parts.push(`**${version.title}** (${version.yield.value} ${version.yield.unit})`);
    if (version.oven?.temperature != null) {
      parts.push(`Oven: ${version.oven.temperature}°${version.oven.unit || 'C'}`);
    }
    if (version.timing?.prep_minutes != null || version.timing?.cook_minutes != null) {
      parts.push(
        `Timing: Prep ${version.timing.prep_minutes ?? '-'} min, Cook ${version.timing.cook_minutes ?? '-'} min`
      );
    }
    parts.push('\n**Ingredients:**');
    for (const ing of version.ingredients) {
      parts.push(`- ${ing.name}: ${ing.quantity} ${ing.unit}`);
    }
    parts.push('\n**Steps:**');
    for (const st of version.steps) {
      parts.push(`${st.position}. ${st.instruction}`);
    }
  } else if (tutorials.length > 0) {
    const { tutorial } = tutorials[0];
    parts.push(`**${tutorial.title}**`);
    if (tutorial.description) parts.push(tutorial.description);
    if (tutorial.steps?.length) {
      parts.push('\n**Steps:**');
      tutorial.steps.forEach((s, idx) => parts.push(`${idx + 1}. ${s}`));
    }
  } else if (articles.length > 0) {
    const { article } = articles[0];
    parts.push(`**${article.title}**`);
    parts.push(article.content);
  } else {
    for (const c of evidenceChunks.slice(0, 3)) {
      parts.push(c.text);
    }
  }

  const seenIds = new Set();
  const citations = [];
  for (const c of evidenceChunks) {
    const sid = String(c.entity_id);
    if (seenIds.has(sid)) continue;
    seenIds.add(sid);
    citations.push({
      source_id: sid,
      version_id: String(c.version_id),
      title: c.title,
      section: c.section,
    });
  }

  const tutorial_links = allowedTutorials.map((t) => ({
    tutorial_id: String(t._id),
    title: t.title,
    url: t.exact_url,
  }));

  return {
    status: 'answered',
    language,
    intent: policyDecision.intent,
    answer_markdown: parts.join('\n'),
    citations,
    tutorial_links,
    model: 'extractive-db-v1',
    usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
  };
}
