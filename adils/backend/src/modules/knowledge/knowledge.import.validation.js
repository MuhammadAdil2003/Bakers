import Joi from 'joi';
import { createRecipeSchema, createTutorialSchema, createBakingKnowledgeSchema } from './knowledge.validation.js';

export const IMPORT_PACKAGE_VERSION = '1.0';
export const MAX_RECORDS_PER_TYPE = 500;

// Transactional / user data is never imported through a knowledge package.
export const FORBIDDEN_SECTIONS = ['products', 'courses', 'orders', 'users', 'carts', 'reviews', 'categories', 'enrollments', 'customizations', 'payments'];

const externalId = Joi.string().trim().max(100).allow('', null);
const provenance = Joi.alternatives().try(Joi.string().trim().max(500), Joi.object().unknown(true)).allow(null);

// Records use the real schemas. Server-controlled fields (status, ids, source_id, tutorial_ids) are not accepted.
export const importRecipeSchema = createRecipeSchema
  .fork(['tutorial_ids', 'source_id'], (s) => s.forbidden())
  .keys({ external_id: externalId, provenance });

export const importArticleSchema = createBakingKnowledgeSchema.keys({ external_id: externalId, provenance });

export const importTutorialSchema = createTutorialSchema.keys({ external_id: externalId, provenance });

export const importPackageSchema = Joi.object({
  package_version: Joi.string().valid(IMPORT_PACKAGE_VERSION).required(),
  source: Joi.object({
    title: Joi.string().trim().min(2).max(200).required(),
    provided_by: Joi.string().trim().max(200).allow('', null),
    reference: Joi.string().trim().max(500).allow('', null),
    license: Joi.string().trim().max(200).allow('', null),
    description: Joi.string().trim().max(2000).allow('', null),
  }).required(),
  // Records are validated one by one (so one bad record does not hide the others); here only the shape.
  recipes: Joi.array().items(Joi.object().unknown(true)).max(MAX_RECORDS_PER_TYPE).default([]),
  articles: Joi.array().items(Joi.object().unknown(true)).max(MAX_RECORDS_PER_TYPE).default([]),
  tutorials: Joi.array().items(Joi.object().unknown(true)).max(MAX_RECORDS_PER_TYPE).default([]),
})
  .or('recipes', 'articles', 'tutorials')
  .unknown(false);

export function joiErrors(error) {
  return (error?.details || []).map((d) => ({ path: d.path.join('.'), message: d.message.replace(/"/g, "'") }));
}
