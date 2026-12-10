import Joi from 'joi';

const productFields = {
  name: Joi.string().trim().min(2).max(120),
  description: Joi.string().trim().max(2000).allow(''),
  category: Joi.string().trim().min(2).max(60),
  price: Joi.number().min(0),
  discount: Joi.number().min(0).max(100),
  stock: Joi.number().integer().min(0),
  imageUrls: Joi.array().items(Joi.string().max(2048)).max(8),
};

export const createShopProductSchema = Joi.object({
  ...productFields,
  name: productFields.name.required(),
  category: productFields.category.required(),
  price: productFields.price.required(),
  stock: productFields.stock.required(),
  discount: productFields.discount.default(0),
  description: productFields.description.default(''),
  imageUrls: productFields.imageUrls.default([]),
}).unknown(false);

export const updateShopProductSchema = Joi.object(productFields)
  .min(1)
  .unknown(false);

export const setShopProductVisibilitySchema = Joi.object({
  isHidden: Joi.boolean().required(),
}).unknown(false);
