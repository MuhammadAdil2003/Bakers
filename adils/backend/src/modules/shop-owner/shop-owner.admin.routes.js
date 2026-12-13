import express from 'express';
import { protect } from '../../middlewares/auth.middleware.js';
import { authorize } from '../../middlewares/role.middleware.js';
import { ROLES } from '../../utils/constants.js';
import {
  deleteShopOwner,
  getShopOwnerRequests,
  updateShopOwnerStatus,
  warnShopOwner,
} from './shop-owner.controller.js';

const router = express.Router();

router.use(protect, authorize(ROLES.ADMIN));
router.get('/', getShopOwnerRequests);
router.patch('/:id/status', updateShopOwnerStatus);
router.post('/:id/warn', warnShopOwner);
router.delete('/:id', deleteShopOwner);

export default router;
