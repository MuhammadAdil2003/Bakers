import Joi from 'joi';

const ingredientSchema = Joi.object({
  position: Joi.number().integer().min(1).required(),
  name: Joi.string().trim().min(1).max(200).required(),
  canonical_ingredient_id: Joi.string().trim().allow('', null),
  raw_text: Joi.string().trim().max(300).allow('', null),
  // A quantity and unit are required unless raw_text preserves an unmeasured source line.
  quantity: Joi.number()
    .min(0)
    .allow(null)
    .when('raw_text', { is: Joi.string().min(1).required(), then: Joi.optional(), otherwise: Joi.required().invalid(null) }),
  unit: Joi.string()
    .trim()
    .max(50)
    .allow('', null)
    .when('raw_text', { is: Joi.string().min(1).required(), then: Joi.optional(), otherwise: Joi.string().min(1).required().invalid('', null) }),
  preparation_note: Joi.string().trim().max(200).allow('', null),
  optional: Joi.boolean().default(false),
  group_name: Joi.string().trim().max(100).allow('', null),
  substitution_reference_ids: Joi.array().items(Joi.string().trim()).default([]),
});

const stepSchema = Joi.object({
  position: Joi.number().integer().min(1).required(),
  instruction: Joi.string().trim().min(1).max(2000).required(),
  duration_minutes: Joi.number().min(0).allow(null),
  temperature: Joi.number().allow(null),
  temperature_unit: Joi.string().valid('C', 'F').allow(null),
  equipment: Joi.string().trim().max(150).allow('', null),
  visual_asset_path: Joi.string().trim().max(500).allow('', null),
  safety_note: Joi.string().trim().max(500).allow('', null),
});

export const createRecipeSchema = Joi.object({
  title: Joi.string().trim().min(2).max(200).required(),
  description: Joi.string().trim().max(2000).allow('', null),
  category_id: Joi.string().trim().min(1).max(100).required(),
  language: Joi.string().valid('en', 'ur', 'roman_ur').default('en'),
  alternate_names: Joi.array().items(Joi.string().trim().max(200)).default([]),
  yield: Joi.object({
    value: Joi.number().positive().required(),
    unit: Joi.string().trim().min(1).max(50).required(),
  }).required(),
  timing: Joi.object({
    prep_minutes: Joi.number().min(0).allow(null),
    cook_minutes: Joi.number().min(0).allow(null),
    total_minutes: Joi.number().min(0).allow(null),
  }).default({}),
  oven: Joi.object({
    temperature: Joi.number().allow(null),
    unit: Joi.string().valid('C', 'F').allow(null),
  }).default({}),
  pan: Joi.object({
    shape: Joi.string().trim().max(100).allow('', null),
    size: Joi.string().trim().max(100).allow('', null),
  }).default({}),
  dietary_tags: Joi.array().items(Joi.string().trim().max(50)).default([]),
  difficulty: Joi.string().valid('beginner', 'intermediate', 'advanced').default('beginner'),
  ingredients: Joi.array().items(ingredientSchema).min(1).required(),
  steps: Joi.array().items(stepSchema).min(1).required(),
  tutorial_ids: Joi.array().items(Joi.string().hex().length(24)).default([]),
  source_id: Joi.string().hex().length(24).allow(null),
  notes: Joi.string().trim().max(2000).allow('', null),
  provenance: Joi.string().trim().max(500).allow('', null),
});

export const updateRecipeDraftSchema = createRecipeSchema.keys({
  expected_version: Joi.number().integer().min(1).optional(),
});

export const rejectRecipeSchema = Joi.object({
  reason: Joi.string().trim().min(3).max(500).required(),
});

export const rollbackRecipeSchema = Joi.object({
  version_id: Joi.string().hex().length(24).required(),
  reason: Joi.string().trim().max(500).allow('', null),
});

export const createTutorialSchema = Joi.object({
  title: Joi.string().trim().min(2).max(200).required(),
  description: Joi.string().trim().max(2000).allow('', null),
  language: Joi.string().valid('en', 'ur', 'roman_ur').default('en'),
  category: Joi.string().trim().max(100).allow('', null),
  exact_url: Joi.string().uri({ scheme: ['http', 'https'] }).required(),
  provider: Joi.string().trim().max(100).allow('', null),
  duration: Joi.string().trim().max(50).allow('', null),
  steps: Joi.array().items(Joi.string().trim()).default([]),
  access_level: Joi.string().valid('public', 'authenticated', 'enrolled').default('public'),
});

export const createBakingKnowledgeSchema = Joi.object({
  title: Joi.string().trim().min(2).max(200).required(),
  content: Joi.string().trim().min(10).max(50000).required(),
  content_type: Joi.string()
    .valid('technique', 'troubleshooting', 'storage', 'equipment', 'baking_science', 'substitution', 'beginner_guide')
    .required(),
  language: Joi.string().valid('en', 'ur', 'roman_ur').default('en'),
  tags: Joi.array().items(Joi.string().trim().max(50)).default([]),
  source_page_or_section: Joi.string().trim().max(200).allow('', null),
});
