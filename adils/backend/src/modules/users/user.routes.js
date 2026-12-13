import express from 'express';
import {
  getProfile,
  updateProfile,
  getWishlist,
  toggleWishlist,
  getAllUsers,
  getUserById,
  updateUserStatus,
  updateProfileAvatar,
  changeUserPassword,
  deleteProfile,
  getProfilePaymentDetails,
  updateProfilePaymentDetails,
} from './user.controller.js';
import { protect } from '../../middlewares/auth.middleware.js';
import { authorize } from '../../middlewares/role.middleware.js';
import { ROLES } from '../../utils/constants.js';
import { upload } from '../uploads/upload.middleware.js';

const router = express.Router();

router.use(protect);

router.get('/profile', getProfile);
router.put('/profile', updateProfile);
router.delete('/profile', deleteProfile);
router.post('/profile/avatar', upload.single('image'), updateProfileAvatar);
router.patch('/profile/password', changeUserPassword);
router.get('/profile/payment-details', getProfilePaymentDetails);
router.put('/profile/payment-details', updateProfilePaymentDetails);

router.get('/wishlist', getWishlist);
router.post('/wishlist/:productId', toggleWishlist);
router.put('/wishlist/:productId', toggleWishlist);
router.put('/wishlist', toggleWishlist);

// Admin Only Routes
router.get('/all', authorize(ROLES.ADMIN), getAllUsers);
router.get('/admin/users', authorize(ROLES.ADMIN), getAllUsers);
router.get('/:id', authorize(ROLES.ADMIN), getUserById);
router.put('/:id/status', authorize(ROLES.ADMIN), updateUserStatus);

export default router;
