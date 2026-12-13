import { asyncHandler } from '../../utils/asyncHandler.js';
import { ApiError } from '../../utils/ApiError.js';
import { ApiResponse } from '../../utils/ApiResponse.js';
import { ComplaintService } from './complaint.service.js';
import {
  complaintShopActionSchema,
  createComplaintSchema,
  issueWarningSchema,
  updateComplaintStatusSchema,
} from './complaint.validation.js';
import { COMPLAINT_STATUSES } from './complaint.model.js';

export const submitComplaint = asyncHandler(async (req, res) => {
  const { error, value } = createComplaintSchema.validate(req.body);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const complaint = await ComplaintService.createComplaint(req.user, value);
  res.status(201).json(new ApiResponse(201, complaint, 'Complaint submitted successfully'));
});

export const getMyComplaints = asyncHandler(async (req, res) => {
  const complaints = await ComplaintService.getMyComplaints(req.user._id);
  res.status(200).json(new ApiResponse(200, complaints, 'Your complaints retrieved'));
});

export const getAdminComplaints = asyncHandler(async (req, res) => {
  const status = req.query.status || 'all';
  if (status !== 'all' && !COMPLAINT_STATUSES.includes(status)) {
    throw new ApiError(400, 'Invalid complaint status filter');
  }

  const result = await ComplaintService.getAdminComplaints(status);
  res.status(200).json(new ApiResponse(200, result, 'Complaints retrieved'));
});

export const updateComplaintStatus = asyncHandler(async (req, res) => {
  const { error, value } = updateComplaintStatusSchema.validate(req.body);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const complaint = await ComplaintService.updateStatus(req.params.id, value, req.user);
  res.status(200).json(new ApiResponse(200, complaint, 'Complaint status updated'));
});

export const warnShopFromComplaint = asyncHandler(async (req, res) => {
  const { error, value } = issueWarningSchema.validate(req.body);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const result = await ComplaintService.issueWarning(req.params.id, value, req.user);
  res.status(201).json(new ApiResponse(201, result, 'Warning issued to shop owner'));
});

export const takeShopActionFromComplaint = asyncHandler(async (req, res) => {
  const { error, value } = complaintShopActionSchema.validate(req.body);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const complaint = await ComplaintService.takeShopAction(req.params.id, value, req.user);
  res.status(200).json(new ApiResponse(200, complaint, 'Shop moderation action applied'));
});
