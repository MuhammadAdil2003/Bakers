import express from 'express';
import {
  uploadShopOwnerImages,
  verifyShopOwnerImageContent,
} from '../../middlewares/upload.middleware.js';
import {
  createShopOwnerDeal,
  deleteShopOwnerDeal,
  getShopOwnerDeals,
  toggleShopOwnerDeal,
  updateShopOwnerDeal,
} from './deal.controller.js';

const router = express.Router();

router.get('/', getShopOwnerDeals);
router.post('/', uploadShopOwnerImages.single('image'), verifyShopOwnerImageContent, createShopOwnerDeal);
router.put('/:id', uploadShopOwnerImages.single('image'), verifyShopOwnerImageContent, updateShopOwnerDeal);
router.patch('/:id/toggle', toggleShopOwnerDeal);
router.delete('/:id', deleteShopOwnerDeal);

export default router;
