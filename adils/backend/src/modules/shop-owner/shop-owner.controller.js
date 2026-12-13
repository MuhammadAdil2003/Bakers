import { asyncHandler } from '../../utils/asyncHandler.js';
import { ApiError } from '../../utils/ApiError.js';
import { ApiResponse } from '../../utils/ApiResponse.js';
import { ShopOwnerService } from './shop-owner.service.js';
import { issueWarningSchema } from '../complaints/complaint.validation.js';
import {
  changeShopOwnerPasswordSchema,
  loginShopOwnerSchema,
  registerShopOwnerSchema,
  updateShopOwnerProfileSchema,
  updateShopStatusSchema,
} from './shop-owner.validation.js';

export const registerShopOwner = asyncHandler(async (req, res) => {
  const { error, value } = registerShopOwnerSchema.validate(req.body);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const logoPath = req.file ? `/uploads/${encodeURIComponent(req.file.filename)}` : '';
  const result = await ShopOwnerService.register(value, logoPath);
  res.status(201).json(new ApiResponse(201, result, 'Shop request submitted for approval'));
});

export const loginShopOwner = asyncHandler(async (req, res) => {
  const { error, value } = loginShopOwnerSchema.validate(req.body);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const result = await ShopOwnerService.login(value);
  res.status(200).json(new ApiResponse(200, result, 'Signed in successfully'));
});

export const getShopOwnerProfile = asyncHandler(async (req, res) => {
  const user = await ShopOwnerService.getProfile(req.user._id);
  res.status(200).json(new ApiResponse(200, user, 'Shop owner profile retrieved'));
});

export const updateShopOwnerProfile = asyncHandler(async (req, res) => {
  const { error, value } = updateShopOwnerProfileSchema.validate(req.body);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const logoPath = req.file ? `/uploads/${encodeURIComponent(req.file.filename)}` : '';
  const user = await ShopOwnerService.updateProfile(req.user._id, value, logoPath);
  res.status(200).json(new ApiResponse(200, user, 'Shop profile updated'));
});

export const changeShopOwnerPassword = asyncHandler(async (req, res) => {
  const { error, value } = changeShopOwnerPasswordSchema.validate(req.body);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  await ShopOwnerService.changePassword(req.user._id, value);
  res.status(200).json(new ApiResponse(200, null, 'Password changed successfully'));
});

export const getShopOwnerRequests = asyncHandler(async (req, res) => {
  const validStatuses = ['all', 'pending', 'approved', 'rejected', 'suspended'];
  const status = req.query.status || 'pending';
  if (!validStatuses.includes(status)) {
    throw new ApiError(400, 'Invalid shop request status filter');
  }

  const requests = await ShopOwnerService.getRequests(status);
  res.status(200).json(new ApiResponse(200, requests, 'Shop owner requests retrieved'));
});

export const getPublicBakers = asyncHandler(async (req, res) => {
  const bakers = await ShopOwnerService.getPublicBakers();
  res.status(200).json(new ApiResponse(200, bakers, 'Approved bakers retrieved'));
});

export const updateShopOwnerStatus = asyncHandler(async (req, res) => {
  const { error, value } = updateShopStatusSchema.validate(req.body);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const user = await ShopOwnerService.updateStatus(req.params.id, value, req.user);
  res.status(200).json(new ApiResponse(200, user, 'Shop owner status updated'));
});

export const deleteShopOwner = asyncHandler(async (req, res) => {
  const deleted = await ShopOwnerService.deleteShop(req.params.id, req.user);
  res.status(200).json(new ApiResponse(200, deleted, 'Shop deleted successfully'));
});

export const warnShopOwner = asyncHandler(async (req, res) => {
  const { error, value } = issueWarningSchema.validate(req.body);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const warning = await ShopOwnerService.issueWarningToShop(req.params.id, value, req.user);
  res.status(201).json(new ApiResponse(201, warning, 'Warning issued to shop owner'));
});

export const getMyShopWarnings = asyncHandler(async (req, res) => {
  const warnings = await ShopOwnerService.getWarningsForOwner(req.user._id);
  res.status(200).json(new ApiResponse(200, warnings, 'Shop warnings retrieved'));
});

export const acknowledgeMyShopWarning = asyncHandler(async (req, res) => {
  const warning = await ShopOwnerService.acknowledgeWarning(req.user._id, req.params.id);
  res.status(200).json(new ApiResponse(200, warning, 'Warning acknowledged'));
});
