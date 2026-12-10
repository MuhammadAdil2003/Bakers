import express from 'express';
import {
  getShopOwnerReviews,
  replyToShopOwnerReview,
} from './shop-owner.reviews.controller.js';

const router = express.Router();

router.get('/', getShopOwnerReviews);
router.patch('/:reviewId/reply', replyToShopOwnerReview);

export default router;
