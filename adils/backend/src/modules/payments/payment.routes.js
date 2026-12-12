import express from 'express';
import {
  createPaymentIntent,
  createCheckoutSession,
  createPaymentSetupIntent,
  getSavedPaymentMethods,
  removeSavedPaymentMethod,
  verifyPayment,
} from './payment.controller.js';
import { protect } from '../../middlewares/auth.middleware.js';

const router = express.Router();

router.post('/create-payment-intent', protect, createPaymentIntent);
router.post('/create-checkout-session', protect, createCheckoutSession);
router.post('/verify', protect, verifyPayment);
router.post('/setup-intent', protect, createPaymentSetupIntent);
router.get('/methods', protect, getSavedPaymentMethods);
router.delete('/methods/:id', protect, removeSavedPaymentMethod);

export default router;
