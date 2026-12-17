import { asyncHandler } from '../../utils/asyncHandler.js';
import { ApiError } from '../../utils/ApiError.js';
import { ApiResponse } from '../../utils/ApiResponse.js';
import { DealService } from './deal.service.js';
import { upsertDealSchema } from './deal.validation.js';

function parseDealBody(req) {
  const body = { ...(req.body || {}) };
  if (req.file) {
    body.image = `/uploads/${encodeURIComponent(req.file.filename)}`;
  }
  return upsertDealSchema.validate(body);
}

export const getPublicDeals = asyncHandler(async (req, res) => {
  const deals = await DealService.getPublicActiveDeals(req.query);
  res.status(200).json(new ApiResponse(200, deals, 'Active deals fetched successfully'));
});

export const getAdminDeals = asyncHandler(async (req, res) => {
  const deals = await DealService.getAdminDeals(req.query);
  res.status(200).json(new ApiResponse(200, deals, 'Admin deals fetched successfully'));
});

export const createAdminDeal = asyncHandler(async (req, res) => {
  const { error, value } = parseDealBody(req);
  if (error) throw new ApiError(400, error.details[0].message);

  const deal = await DealService.createAdminDeal(req.user, value);
  res.status(201).json(new ApiResponse(201, deal, 'Special deal created successfully'));
});

export const updateAdminDeal = asyncHandler(async (req, res) => {
  const { error, value } = parseDealBody(req);
  if (error) throw new ApiError(400, error.details[0].message);

  const deal = await DealService.updateAdminDeal(req.params.id, req.user, value);
  res.status(200).json(new ApiResponse(200, deal, 'Special deal updated successfully'));
});

export const toggleAdminDeal = asyncHandler(async (req, res) => {
  const deal = await DealService.toggleAdminDeal(req.params.id, req.user);
  res.status(200).json(new ApiResponse(200, deal, 'Special deal status updated'));
});

export const deleteAdminDeal = asyncHandler(async (req, res) => {
  await DealService.deleteAdminDeal(req.params.id, req.user);
  res.status(200).json(new ApiResponse(200, null, 'Special deal deleted'));
});

export const getShopOwnerDeals = asyncHandler(async (req, res) => {
  const deals = await DealService.getShopOwnerDeals(req.user._id);
  res.status(200).json(new ApiResponse(200, deals, 'Shop deals fetched successfully'));
});

export const createShopOwnerDeal = asyncHandler(async (req, res) => {
  const { error, value } = parseDealBody(req);
  if (error) throw new ApiError(400, error.details[0].message);

  const deal = await DealService.createShopOwnerDeal(req.user, value);
  res.status(201).json(new ApiResponse(201, deal, 'Shop special deal created'));
});

export const updateShopOwnerDeal = asyncHandler(async (req, res) => {
  const { error, value } = parseDealBody(req);
  if (error) throw new ApiError(400, error.details[0].message);

  const deal = await DealService.updateShopOwnerDeal(req.params.id, req.user, value);
  res.status(200).json(new ApiResponse(200, deal, 'Shop special deal updated'));
});

export const toggleShopOwnerDeal = asyncHandler(async (req, res) => {
  const deal = await DealService.toggleShopOwnerDeal(req.params.id, req.user._id);
  res.status(200).json(new ApiResponse(200, deal, 'Shop deal status updated'));
});

export const deleteShopOwnerDeal = asyncHandler(async (req, res) => {
  await DealService.deleteShopOwnerDeal(req.params.id, req.user._id);
  res.status(200).json(new ApiResponse(200, null, 'Shop deal deleted'));
});
