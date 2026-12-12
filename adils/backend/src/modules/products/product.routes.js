import express from 'express';
import {
  createProduct,
  getProducts,
  getProductById,
  updateProduct,
  deleteProduct,
  getProductImage,
} from './product.controller.js';
import { optionalAuth, protect } from '../../middlewares/auth.middleware.js';
import { authorize } from '../../middlewares/role.middleware.js';
import { ROLES } from '../../utils/constants.js';
import { getProductReviews, createProductReview } from '../reviews/review.controller.js';

const router = express.Router();

router.get('/', optionalAuth, getProducts);
router.get('/:id/image', getProductImage);
router.get('/:id/reviews', getProductReviews);
router.post('/:id/reviews', protect, createProductReview);
router.get('/:id', optionalAuth, getProductById);

// Admin / Staff protected routes
router.post('/', protect, authorize(ROLES.ADMIN, ROLES.STAFF), createProduct);
router.put('/:id', protect, authorize(ROLES.ADMIN, ROLES.STAFF), updateProduct);
router.delete('/:id', protect, authorize(ROLES.ADMIN), deleteProduct);

export default router;
