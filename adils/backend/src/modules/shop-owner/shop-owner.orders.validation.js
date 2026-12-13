import Joi from 'joi';
import { ORDER_STATUS } from '../orders/order.constants.js';

export const listShopOrdersQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
}).unknown(false);

export const shopOwnerReportQuerySchema = Joi.object({
  from: Joi.date().iso().required(),
  to: Joi.date().iso().required(),
}).custom((value, helpers) => {
  const from = new Date(value.from);
  const to = new Date(value.to);
  from.setUTCHours(0, 0, 0, 0);
  to.setUTCHours(23, 59, 59, 999);

  if (from > to) {
    return helpers.error('date.greater', { limit: 'start date' });
  }
  if (to.getTime() - from.getTime() > 366 * 24 * 60 * 60 * 1000) {
    return helpers.error('date.max');
  }
  return value;
}).unknown(false);

export const updateShopOrderItemStatusSchema = Joi.object({
  status: Joi.string()
    .valid(
      ORDER_STATUS.CONFIRMED,
      ORDER_STATUS.PREPARING,
      ORDER_STATUS.READY_FOR_PICKUP,
      ORDER_STATUS.OUT_FOR_DELIVERY,
      ORDER_STATUS.DELIVERED,
      ORDER_STATUS.CANCELLED
    ),
  estimatedDeliveryAt: Joi.date().iso().min('now').allow(null),
}).or('status', 'estimatedDeliveryAt').unknown(false);
