import crypto from 'crypto';
import { normalizeForEmbedding } from '../../providers/embedding.provider.js';

export function sha256(input) {
  return crypto.createHash('sha256').update(String(input)).digest('hex');
}

export function buildRecipeChunks(versionDoc) {
  const recipeId = String(versionDoc.recipe_id);
  const versionId = String(versionDoc._id);
  const baseMeta = {
    recipe_id: recipeId,
    version_id: versionId,
    title: versionDoc.title,
    category: versionDoc.category_id,
    language: versionDoc.language,
    dietary_tags: versionDoc.dietary_tags || [],
    yield: versionDoc.yield,
  };

  const chunks = [];

  // 1. Overview chunk
  const overviewParts = [
    `Recipe: ${versionDoc.title}`,
    versionDoc.alternate_names?.length ? `Also known as: ${versionDoc.alternate_names.join(', ')}` : '',
    `Category: ${versionDoc.category_id}`,
    `Yield: ${versionDoc.yield.value} ${versionDoc.yield.unit}`,
    versionDoc.timing?.prep_minutes != null ? `Prep time: ${versionDoc.timing.prep_minutes} min` : '',
    versionDoc.timing?.cook_minutes != null ? `Cook time: ${versionDoc.timing.cook_minutes} min` : '',
    versionDoc.oven?.temperature != null ? `Oven: ${versionDoc.oven.temperature}°${versionDoc.oven.unit || 'C'}` : '',
    versionDoc.pan?.size ? `Pan: ${versionDoc.pan.shape || ''} ${versionDoc.pan.size}`.trim() : '',
    versionDoc.dietary_tags?.length ? `Dietary: ${versionDoc.dietary_tags.join(', ')}` : '',
    versionDoc.description || '',
  ].filter(Boolean);

  const overviewText = overviewParts.join('\n');
  chunks.push({
    chunk_id: `${recipeId}:${versionId}:overview`,
    entity_type: 'recipe',
    entity_id: versionDoc.recipe_id,
    version_id: versionDoc._id,
    source_id: versionDoc.source_id || null,
    title: versionDoc.title,
    section: 'Overview',
    content_type: 'recipe',
    category: versionDoc.category_id,
    language: versionDoc.language,
    visibility: 'public',
    text: overviewText,
    normalized_text: normalizeForEmbedding(overviewText),
    content_hash: sha256(overviewText),
    metadata: baseMeta,
  });

  // 2. Ingredients chunk (keep intact)
  const ingLines = (versionDoc.ingredients || [])
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((ing) => {
      const grp = ing.group_name ? `[${ing.group_name}] ` : '';
      const note = ing.preparation_note ? ` (${ing.preparation_note})` : '';
      return `${ing.position}. ${grp}${ing.name}: ${ing.quantity} ${ing.unit}${note}`;
    });
  const ingText = `Ingredients for ${versionDoc.title} (${versionDoc.yield.value} ${versionDoc.yield.unit}):\n${ingLines.join('\n')}`;
  chunks.push({
    chunk_id: `${recipeId}:${versionId}:ingredients`,
    entity_type: 'recipe',
    entity_id: versionDoc.recipe_id,
    version_id: versionDoc._id,
    source_id: versionDoc.source_id || null,
    title: versionDoc.title,
    section: 'Ingredients',
    content_type: 'recipe',
    category: versionDoc.category_id,
    language: versionDoc.language,
    visibility: 'public',
    text: ingText,
    normalized_text: normalizeForEmbedding(ingText),
    content_hash: sha256(ingText),
    metadata: baseMeta,
  });

  // 3. Method steps chunk(s)
  const sortedSteps = (versionDoc.steps || []).slice().sort((a, b) => a.position - b.position);
  const stepLines = sortedSteps.map((st) => {
    const extras = [];
    if (st.duration_minutes != null) extras.push(`${st.duration_minutes} min`);
    if (st.temperature != null) extras.push(`${st.temperature}°${st.temperature_unit || 'C'}`);
    const extraStr = extras.length ? ` [${extras.join(', ')}]` : '';
    return `Step ${st.position}: ${st.instruction}${extraStr}`;
  });
  const methodText = `Method for ${versionDoc.title}:\n${stepLines.join('\n')}`;
  chunks.push({
    chunk_id: `${recipeId}:${versionId}:method`,
    entity_type: 'recipe',
    entity_id: versionDoc.recipe_id,
    version_id: versionDoc._id,
    source_id: versionDoc.source_id || null,
    title: versionDoc.title,
    section: 'Method',
    content_type: 'recipe',
    category: versionDoc.category_id,
    language: versionDoc.language,
    visibility: 'public',
    text: methodText,
    normalized_text: normalizeForEmbedding(methodText),
    content_hash: sha256(methodText),
    metadata: baseMeta,
  });

  return chunks;
}

export function buildTutorialChunks(tutorialDoc) {
  const id = String(tutorialDoc._id);
  const text = [
    `Tutorial: ${tutorialDoc.title}`,
    tutorialDoc.description || '',
    tutorialDoc.steps?.length ? `Steps:\n${tutorialDoc.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return [
    {
      chunk_id: `${id}:${id}:tutorial`,
      entity_type: 'tutorial',
      entity_id: tutorialDoc._id,
      version_id: tutorialDoc._id,
      source_id: tutorialDoc.source_id || null,
      title: tutorialDoc.title,
      section: 'Tutorial',
      content_type: 'tutorial',
      category: tutorialDoc.category || 'tutorials',
      language: tutorialDoc.language,
      visibility: tutorialDoc.access_level === 'public' ? 'public' : 'authenticated',
      text,
      normalized_text: normalizeForEmbedding(text),
      content_hash: sha256(text),
      metadata: { exact_url: tutorialDoc.exact_url },
    },
  ];
}

export function buildBakingKnowledgeChunks(doc) {
  const id = String(doc._id);
  const text = `${doc.title}\n${doc.content}`;
  return [
    {
      chunk_id: `${id}:${id}:knowledge`,
      entity_type: 'baking_knowledge',
      entity_id: doc._id,
      version_id: doc._id,
      source_id: doc.source_id || null,
      title: doc.title,
      section: doc.source_page_or_section || doc.content_type,
      content_type: doc.content_type,
      category: doc.content_type,
      language: doc.language,
      visibility: 'public',
      text,
      normalized_text: normalizeForEmbedding(text),
      content_hash: sha256(text),
      metadata: { tags: doc.tags || [] },
    },
  ];
}
