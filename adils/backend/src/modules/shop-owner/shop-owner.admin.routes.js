import express from 'express';
import { protect } from '../../middlewares/auth.middleware.js';
import { authorize } from '../../middlewares/role.middleware.js';
import { ROLES } from '../../utils/constants.js';
import {
  getShopOwnerRequests,
  updateShopOwnerStatus,
} from './shop-owner.controller.js';

const router = express.Router();

router.use(protect, authorize(ROLES.ADMIN, ROLES.STAFF));
router.get('/', getShopOwnerRequests);
router.patch('/:id/status', updateShopOwnerStatus);

export default router;
