import { ApiError } from '../../utils/ApiError.js';
import { ApiResponse } from '../../utils/ApiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ReviewService } from './review.service.js';
import {
  createReviewSchema,
  listReviewsQuerySchema,
} from './review.validation.js';

export const getProductReviews = asyncHandler(async (req, res) => {
  const { error, value } = listReviewsQuerySchema.validate(req.query);
  if (error) throw new ApiError(400, error.details[0].message);

  const result = await ReviewService.getProductReviews(req.params.id, value);
  res.status(200).json(new ApiResponse(200, result, 'Product reviews retrieved'));
});

export const createProductReview = asyncHandler(async (req, res) => {
  const { error, value } = createReviewSchema.validate(req.body);
  if (error) throw new ApiError(400, error.details[0].message);

  const review = await ReviewService.createProductReview(req.user._id, req.params.id, value);
  res.status(201).json(new ApiResponse(201, review, 'Review submitted'));
});
