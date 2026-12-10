import express from 'express';
import {
  getShopOwnerOrders,
  updateShopOwnerOrderItemStatus,
} from './shop-owner.orders.controller.js';

const router = express.Router();

router.get('/', getShopOwnerOrders);
router.patch('/:orderId/items/:itemId/status', updateShopOwnerOrderItemStatus);

export default router;
