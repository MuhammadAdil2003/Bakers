import Joi from 'joi';
import { DEAL_DISCOUNT_TYPES } from './deal.model.js';

export const upsertDealSchema = Joi.object({
  title: Joi.string().trim().min(3).max(140).required(),
  description: Joi.string().trim().max(600).allow('').default(''),
  eventTag: Joi.string().trim().max(60).allow('').default('Special Offer'),
  promoCode: Joi.string().trim().uppercase().max(40).allow('').default(''),
  discountType: Joi.string().valid(...DEAL_DISCOUNT_TYPES).default('percentage'),
  discountValue: Joi.number().min(0).max(100000).default(0),
  badgeText: Joi.string().trim().max(40).allow('').default(''),
  minOrderAmount: Joi.number().min(0).max(1000000).default(0),
  category: Joi.string().trim().max(60).allow('').default('All'),
  image: Joi.string().trim().max(2000).allow('').default(''),
  startsAt: Joi.date().iso().allow(null, '').default(null),
  expiresAt: Joi.date().iso().allow(null, '').default(null),
  isActive: Joi.boolean().default(true),
}).unknown(false);
