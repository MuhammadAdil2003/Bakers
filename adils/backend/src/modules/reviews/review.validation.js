import Joi from 'joi';

export const createReviewSchema = Joi.object({
  rating: Joi.number().integer().min(1).max(5).required(),
  comment: Joi.string().trim().min(3).max(2000).required(),
}).unknown(false);

export const reviewReplySchema = Joi.object({
  reply: Joi.string().trim().min(1).max(2000).required(),
}).unknown(false);

export const listReviewsQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
}).unknown(false);
