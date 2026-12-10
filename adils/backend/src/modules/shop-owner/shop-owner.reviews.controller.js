import { ApiError } from '../../utils/ApiError.js';
import { ApiResponse } from '../../utils/ApiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ReviewService } from '../reviews/review.service.js';
import { reviewReplySchema, listReviewsQuerySchema } from '../reviews/review.validation.js';

export const getShopOwnerReviews = asyncHandler(async (req, res) => {
  const { error, value } = listReviewsQuerySchema.validate(req.query);
  if (error) throw new ApiError(400, error.details[0].message);

  const result = await ReviewService.getShopOwnerReviews(req.user._id, value);
  res.status(200).json(new ApiResponse(200, result, 'Shop reviews retrieved'));
});

export const replyToShopOwnerReview = asyncHandler(async (req, res) => {
  const { error, value } = reviewReplySchema.validate(req.body);
  if (error) throw new ApiError(400, error.details[0].message);

  const review = await ReviewService.replyToReview(req.user._id, req.params.reviewId, value.reply);
  res.status(200).json(new ApiResponse(200, review, 'Review reply saved'));
});
