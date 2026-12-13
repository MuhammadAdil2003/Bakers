import express from 'express';
import { protect } from '../../middlewares/auth.middleware.js';
import { authorize } from '../../middlewares/role.middleware.js';
import { ROLES } from '../../utils/constants.js';
import {
  getAdminComplaints,
  takeShopActionFromComplaint,
  updateComplaintStatus,
  warnShopFromComplaint,
} from './complaint.controller.js';

const router = express.Router();

// Strictly Main Admin ONLY
router.use(protect, authorize(ROLES.ADMIN));
router.get('/', getAdminComplaints);
router.patch('/:id/status', updateComplaintStatus);
router.post('/:id/warn', warnShopFromComplaint);
router.post('/:id/shop-action', takeShopActionFromComplaint);

export default router;
