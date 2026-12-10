import express from 'express';
import {
  uploadShopOwnerImages,
  verifyShopOwnerImageContent,
} from '../../middlewares/upload.middleware.js';
import {
  createShopProduct,
  deleteShopProduct,
  getShopProducts,
  setShopProductVisibility,
  updateShopProduct,
} from './shop-owner.products.controller.js';

const router = express.Router();

router.get('/', getShopProducts);
router.post(
  '/',
  uploadShopOwnerImages.array('images', 8),
  verifyShopOwnerImageContent,
  createShopProduct
);
router.put(
  '/:id',
  uploadShopOwnerImages.array('images', 8),
  verifyShopOwnerImageContent,
  updateShopProduct
);
router.delete('/:id', deleteShopProduct);
router.patch('/:id/visibility', setShopProductVisibility);

export default router;
