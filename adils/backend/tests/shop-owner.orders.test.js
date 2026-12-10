import { jest } from '@jest/globals';
import mongoose from 'mongoose';
import { Order } from '../src/modules/orders/order.model.js';
import { OrderService } from '../src/modules/orders/order.service.js';
import { Product } from '../src/modules/products/product.model.js';
import {
  isShopOwnerOrderItem,
  ShopOwnerOrderService,
} from '../src/modules/shop-owner/shop-owner.orders.service.js';

describe('Shop owner order management', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('only considers order items belonging to the authenticated shop', () => {
    const ownerId = new mongoose.Types.ObjectId();
    const otherOwnerId = new mongoose.Types.ObjectId();
    const ownerProduct = { shopOwner: ownerId };

    expect(isShopOwnerOrderItem({ shopOwner: ownerId }, ownerId)).toBe(true);
    expect(isShopOwnerOrderItem({ shopOwner: otherOwnerId }, ownerId)).toBe(false);
    expect(isShopOwnerOrderItem({ shopOwner: null, product: ownerProduct }, ownerId)).toBe(true);
  });

  it('does not update an order item owned by another shop', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const itemId = new mongoose.Types.ObjectId();
    const otherOwnerId = new mongoose.Types.ObjectId();
    const item = { _id: itemId, shopOwner: otherOwnerId, ownerStatus: 'pending' };
    const order = {
      items: {
        id: jest.fn(() => item),
        every: jest.fn(() => false),
      },
      save: jest.fn(),
    };
    const query = {
      populate: jest.fn().mockReturnThis(),
      then: (resolve, reject) => Promise.resolve(order).then(resolve, reject),
    };
    jest.spyOn(Order, 'findById').mockReturnValue(query);

    await expect(
      ShopOwnerOrderService.updateItemStatus(
        ownerId,
        new mongoose.Types.ObjectId(),
        itemId,
        'confirmed'
      )
    ).rejects.toMatchObject({ statusCode: 404 });
    expect(order.save).not.toHaveBeenCalled();
  });

  it('stores the discounted sale price and owner snapshot in a new order', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const productId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    const product = {
      _id: productId,
      shopOwner: ownerId,
      name: 'Owner Cake',
      title: 'Owner Cake',
      price: 100,
      discount: 10,
      stock: 8,
      isAvailable: true,
      image: '/uploads/cake.webp',
    };
    const createdOrder = { populate: jest.fn().mockResolvedValue(null) };
    jest.spyOn(Product, 'findById').mockResolvedValue(product);
    const createOrder = jest.spyOn(Order, 'create').mockResolvedValue(createdOrder);

    await OrderService.createOrder(userId, {
      items: [{ product: productId.toString(), quantity: 2 }],
    });

    const savedItem = createOrder.mock.calls[0][0].items[0];
    expect(savedItem.price).toBe(90);
    expect(savedItem.shopOwner.toString()).toBe(ownerId.toString());
    expect(savedItem.ownerStatus).toBe('pending');
  });

  it('builds date reports from only the authenticated owner non-cancelled order items', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const productId = new mongoose.Types.ObjectId();
    const productQuery = {
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue([{ _id: productId }]),
    };
    jest.spyOn(Product, 'find').mockReturnValue(productQuery);
    const aggregate = jest.spyOn(Order, 'aggregate').mockResolvedValue([{
      summary: [{ totalSales: 90.5, totalItems: 1, totalOrders: 1 }],
      dailySales: [{ date: '2026-01-02', sales: 90.5, totalItems: 1, totalOrders: 1 }],
      bestSellers: [{ productId, title: 'Owner Cake', quantity: 1, sales: 90.5 }],
    }]);

    const report = await ShopOwnerOrderService.getReports(ownerId, {
      from: new Date('2026-01-01T00:00:00.000Z'),
      to: new Date('2026-01-31T00:00:00.000Z'),
    });

    const pipeline = aggregate.mock.calls[0][0];
    expect(pipeline[0].$match.$or[0]['items.shopOwner']).toBe(ownerId);
    expect(pipeline[0].$match.createdAt.$gte.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(pipeline[0].$match.createdAt.$lte.toISOString()).toBe('2026-01-31T23:59:59.999Z');
    expect(pipeline[2].$match.$or[0]['items.shopOwner']).toBe(ownerId);
    expect(pipeline[2].$match['items.ownerStatus']).toEqual({ $ne: 'cancelled' });
    expect(report.summary.totalSales).toBe(90.5);
    expect(report.bestSellers[0].productId).toBe(productId.toString());
  });
});
