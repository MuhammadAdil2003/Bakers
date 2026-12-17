import express from 'express';
import { uploadShopOwnerImages, verifyShopOwnerImageContent } from '../../middlewares/upload.middleware.js';
import { protect } from '../../middlewares/auth.middleware.js';
import { authorize } from '../../middlewares/role.middleware.js';
import { ROLES } from '../../utils/constants.js';
import {
  acknowledgeMyShopWarning,
  changeShopOwnerPassword,
  getMyShopWarnings,
  getPublicBakers,
  getShopOwnerProfile,
  loginShopOwner,
  registerShopOwner,
  updateShopOwnerProfile,
} from './shop-owner.controller.js';
import {
  requireApprovedShopOwner,
  requireShopOwner,
} from './shop-owner.middleware.js';
import shopOwnerProductRoutes from './shop-owner.products.routes.js';
import shopOwnerOrderRoutes from './shop-owner.orders.routes.js';
import shopOwnerReviewRoutes from './shop-owner.reviews.routes.js';
import shopOwnerDealRoutes from '../deals/deal.shopOwner.routes.js';
import {
  getShopOwnerDashboard,
  getShopOwnerReports,
} from './shop-owner.orders.controller.js';

const router = express.Router();

router.post('/register', uploadShopOwnerImages.single('logo'), verifyShopOwnerImageContent, registerShopOwner);
router.post('/login', loginShopOwner);
router.get('/public', getPublicBakers);
router.get('/me', protect, authorize(ROLES.SHOP_OWNER), requireShopOwner, getShopOwnerProfile);
router.put(
  '/profile',
  protect,
  authorize(ROLES.SHOP_OWNER),
  requireShopOwner,
  uploadShopOwnerImages.single('logo'),
  verifyShopOwnerImageContent,
  updateShopOwnerProfile
);
router.patch(
  '/settings/password',
  protect,
  authorize(ROLES.SHOP_OWNER),
  requireShopOwner,
  changeShopOwnerPassword
);
router.get(
  '/warnings',
  protect,
  authorize(ROLES.SHOP_OWNER),
  requireShopOwner,
  getMyShopWarnings
);
router.patch(
  '/warnings/:id/acknowledge',
  protect,
  authorize(ROLES.SHOP_OWNER),
  requireShopOwner,
  acknowledgeMyShopWarning
);
router.get(
  '/dashboard',
  protect,
  authorize(ROLES.SHOP_OWNER),
  requireShopOwner,
  requireApprovedShopOwner,
  getShopOwnerDashboard
);
router.get(
  '/reports',
  protect,
  authorize(ROLES.SHOP_OWNER),
  requireShopOwner,
  requireApprovedShopOwner,
  getShopOwnerReports
);
router.use(
  '/products',
  protect,
  authorize(ROLES.SHOP_OWNER),
  requireShopOwner,
  requireApprovedShopOwner,
  shopOwnerProductRoutes
);
router.use(
  '/orders',
  protect,
  authorize(ROLES.SHOP_OWNER),
  requireShopOwner,
  requireApprovedShopOwner,
  shopOwnerOrderRoutes
);
router.use(
  '/reviews',
  protect,
  authorize(ROLES.SHOP_OWNER),
  requireShopOwner,
  requireApprovedShopOwner,
  shopOwnerReviewRoutes
);
router.use(
  '/deals',
  protect,
  authorize(ROLES.SHOP_OWNER),
  requireShopOwner,
  requireApprovedShopOwner,
  shopOwnerDealRoutes
);

export default router;
