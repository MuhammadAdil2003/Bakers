import Joi from 'joi';
import { AdminService } from './admin.service.js';
import { AuditLog } from './auditLog.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { ApiResponse } from '../../utils/ApiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

const updateAdminProfileSchema = Joi.object({
  name: Joi.string().trim().min(2).max(80),
  phone: Joi.string().trim().max(30).allow('', null),
  avatar: Joi.string().trim().max(1000).allow('', null),
  avatarUrl: Joi.string().trim().max(1000).allow('', null),
  theme: Joi.string().valid('light', 'dark', 'system'),
}).unknown(false);

const changeAdminPasswordSchema = Joi.object({
  currentPassword: Joi.string().required(),
  newPassword: Joi.string().min(6).max(128).required(),
}).unknown(false);

export const getDashboardStats = asyncHandler(async (req, res) => {
  const stats = await AdminService.getDashboardStats();
  res.status(200).json(new ApiResponse(200, stats, 'Dashboard stats retrieved successfully'));
});

export const getRevenueStats = asyncHandler(async (req, res) => {
  const revenue = await AdminService.getRevenueStats();
  res.status(200).json(new ApiResponse(200, revenue, 'Revenue stats retrieved successfully'));
});

export const getPopularProducts = asyncHandler(async (req, res) => {
  const products = await AdminService.getPopularProducts();
  res.status(200).json(new ApiResponse(200, products, 'Popular products retrieved successfully'));
});

export const getOrdersBreakdown = asyncHandler(async (req, res) => {
  const statusBreakdown = await AdminService.getOrdersBreakdown();
  res.status(200).json(new ApiResponse(200, { statusBreakdown }, 'Orders status breakdown retrieved successfully'));
});

export const getAuditLogs = asyncHandler(async (req, res) => {
  const { resourceType } = req.query;
  const filter = {};
  if (resourceType && resourceType !== 'all') {
    filter.resourceType = resourceType;
  }

  const logs = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(50);

  const formattedLogs = logs.map((doc) => ({
    id: doc._id.toString(),
    adminName: doc.adminName,
    adminEmail: doc.adminEmail,
    action: doc.action,
    resourceType: doc.resourceType,
    resourceId: doc.resourceId,
    metadata: doc.metadata,
    createdAt: doc.createdAt ? doc.createdAt.toISOString() : new Date().toISOString(),
  }));

  res.status(200).json(new ApiResponse(200, formattedLogs, 'Audit logs retrieved successfully'));
});

export const updateAdminProfile = asyncHandler(async (req, res) => {
  const { error, value } = updateAdminProfileSchema.validate(req.body);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const user = await AdminService.updateProfile(req.user._id, value);
  res.status(200).json(new ApiResponse(200, { user }, 'Profile updated successfully'));
});

export const changeAdminPassword = asyncHandler(async (req, res) => {
  const { error, value } = changeAdminPasswordSchema.validate(req.body);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  await AdminService.changePassword(req.user._id, value);
  res.status(200).json(new ApiResponse(200, null, 'Password changed successfully'));
});
