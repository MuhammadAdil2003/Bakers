import express from 'express';
import { protect } from '../../middlewares/auth.middleware.js';
import { authorize } from '../../middlewares/role.middleware.js';
import { ROLES } from '../../utils/constants.js';
import {
  uploadShopOwnerImages,
  verifyShopOwnerImageContent,
} from '../../middlewares/upload.middleware.js';
import {
  createAdminDeal,
  deleteAdminDeal,
  getAdminDeals,
  toggleAdminDeal,
  updateAdminDeal,
} from './deal.controller.js';

const router = express.Router();

router.use(protect, authorize(ROLES.ADMIN, ROLES.STAFF));
router.get('/', getAdminDeals);
router.post('/', uploadShopOwnerImages.single('image'), verifyShopOwnerImageContent, createAdminDeal);
router.put('/:id', uploadShopOwnerImages.single('image'), verifyShopOwnerImageContent, updateAdminDeal);
router.patch('/:id/toggle', toggleAdminDeal);
router.delete('/:id', deleteAdminDeal);

export default router;
