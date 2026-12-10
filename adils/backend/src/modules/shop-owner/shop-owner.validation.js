import Joi from 'joi';

export const registerShopOwnerSchema = Joi.object({
  name: Joi.string().trim().min(2).max(80).required(),
  email: Joi.string().trim().lowercase().email().max(254).required(),
  password: Joi.string().min(8).max(128).required(),
  phone: Joi.string().trim().min(5).max(30).required(),
  shopName: Joi.string().trim().min(2).max(100).required(),
  address: Joi.string().trim().min(5).max(300).required(),
  description: Joi.string().trim().max(1000).allow('').default(''),
});

export const loginShopOwnerSchema = Joi.object({
  email: Joi.string().trim().lowercase().email().required(),
  password: Joi.string().required(),
});

export const updateShopOwnerProfileSchema = Joi.object({
  name: Joi.string().trim().min(2).max(80).required(),
  phone: Joi.string().trim().min(5).max(30).allow('').required(),
  shopName: Joi.string().trim().min(2).max(100).required(),
  address: Joi.string().trim().min(5).max(300).required(),
  description: Joi.string().trim().max(1000).allow('').default(''),
}).unknown(false);

export const changeShopOwnerPasswordSchema = Joi.object({
  currentPassword: Joi.string().required(),
  newPassword: Joi.string().min(8).max(128).required(),
}).unknown(false);

export const updateShopStatusSchema = Joi.object({
  status: Joi.string().valid('approved', 'rejected', 'suspended').required(),
  reason: Joi.string().trim().max(500).when('status', {
    is: 'rejected',
    then: Joi.required(),
    otherwise: Joi.allow(''),
  }),
});
