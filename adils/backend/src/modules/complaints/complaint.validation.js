import Joi from 'joi';
import { COMPLAINT_CATEGORIES, COMPLAINT_STATUSES } from './complaint.model.js';
import { WARNING_SEVERITIES } from './shopWarning.model.js';

export const createComplaintSchema = Joi.object({
  shopOwnerId: Joi.string().hex().length(24).allow('', null),
  shopName: Joi.string().trim().min(2).max(120).required(),
  category: Joi.string().valid(...COMPLAINT_CATEGORIES).default('other'),
  subject: Joi.string().trim().min(3).max(140).required(),
  description: Joi.string().trim().min(10).max(2000).required(),
  orderReference: Joi.string().trim().max(80).allow('').default(''),
}).unknown(false);

export const updateComplaintStatusSchema = Joi.object({
  status: Joi.string().valid(...COMPLAINT_STATUSES).required(),
  adminNote: Joi.string().trim().max(1000).allow('').default(''),
}).unknown(false);

export const issueWarningSchema = Joi.object({
  severity: Joi.string().valid(...WARNING_SEVERITIES).default('warning'),
  title: Joi.string().trim().min(3).max(140).required(),
  message: Joi.string().trim().min(5).max(1000).required(),
  resolveComplaint: Joi.boolean().default(false),
}).unknown(false);

export const complaintShopActionSchema = Joi.object({
  action: Joi.string().valid('suspend', 'reactivate', 'delete').required(),
  reason: Joi.string().trim().max(500).allow('').default(''),
}).unknown(false);
