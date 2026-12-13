import { ApiError } from '../../utils/ApiError.js';
import { ApiResponse } from '../../utils/ApiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ShopOwnerOrderService } from './shop-owner.orders.service.js';
import {
  listShopOrdersQuerySchema,
  shopOwnerReportQuerySchema,
  updateShopOrderItemStatusSchema,
} from './shop-owner.orders.validation.js';

export const getShopOwnerOrders = asyncHandler(async (req, res) => {
  const { error, value } = listShopOrdersQuerySchema.validate(req.query);
  if (error) throw new ApiError(400, error.details[0].message);

  const result = await ShopOwnerOrderService.getOrders(req.user._id, value);
  res.status(200).json(new ApiResponse(200, result, 'Shop orders retrieved'));
});

export const updateShopOwnerOrderItemStatus = asyncHandler(async (req, res) => {
  const { error, value } = updateShopOrderItemStatusSchema.validate(req.body);
  if (error) throw new ApiError(400, error.details[0].message);

  const order = await ShopOwnerOrderService.updateItemStatus(
    req.user._id,
    req.params.orderId,
    req.params.itemId,
    value.status,
    value.estimatedDeliveryAt
  );
  res.status(200).json(new ApiResponse(200, order, 'Order item status updated'));
});

export const getShopOwnerDashboard = asyncHandler(async (req, res) => {
  const dashboard = await ShopOwnerOrderService.getDashboard(req.user._id);
  res.status(200).json(new ApiResponse(200, dashboard, 'Shop dashboard retrieved'));
});

export const getShopOwnerReports = asyncHandler(async (req, res) => {
  const { error, value } = shopOwnerReportQuerySchema.validate(req.query);
  if (error) throw new ApiError(400, error.details[0].message);

  const report = await ShopOwnerOrderService.getReports(req.user._id, value);
  res.status(200).json(new ApiResponse(200, report, 'Shop sales report retrieved'));
});
