import mongoose from 'mongoose';
import { Order } from '../orders/order.model.js';
import { ORDER_STATUS } from '../orders/order.constants.js';
import { Product } from '../products/product.model.js';
import { ApiError } from '../../utils/ApiError.js';

const nextStatuses = {
  [ORDER_STATUS.PENDING]: [ORDER_STATUS.CONFIRMED, ORDER_STATUS.CANCELLED],
  [ORDER_STATUS.CONFIRMED]: [ORDER_STATUS.PREPARING, ORDER_STATUS.CANCELLED],
  [ORDER_STATUS.PREPARING]: [
    ORDER_STATUS.READY_FOR_PICKUP,
    ORDER_STATUS.OUT_FOR_DELIVERY,
    ORDER_STATUS.CANCELLED,
  ],
  [ORDER_STATUS.READY_FOR_PICKUP]: [ORDER_STATUS.DELIVERED, ORDER_STATUS.CANCELLED],
  [ORDER_STATUS.OUT_FOR_DELIVERY]: [ORDER_STATUS.DELIVERED, ORDER_STATUS.CANCELLED],
  [ORDER_STATUS.DELIVERED]: [],
  [ORDER_STATUS.CANCELLED]: [],
};

function idString(value) {
  return value ? value.toString() : '';
}

export function isShopOwnerOrderItem(item, ownerId) {
  if (item.shopOwner) {
    return idString(item.shopOwner) === idString(ownerId);
  }
  return idString(item.product?.shopOwner) === idString(ownerId);
}

function normalizedStatus(item, orderStatus) {
  if (item.ownerStatus) return item.ownerStatus;
  if (orderStatus === 'processing') return ORDER_STATUS.PREPARING;
  if (orderStatus === 'completed') return ORDER_STATUS.DELIVERED;
  return orderStatus || ORDER_STATUS.PENDING;
}

function ownerItemMatch(ownerId, productIds) {
  const clauses = [{ 'items.shopOwner': ownerId }];
  if (productIds.length) {
    clauses.push({
      $and: [
        { 'items.shopOwner': null },
        { 'items.product': { $in: productIds } },
      ],
    });
  }
  return { $or: clauses };
}

function ownerOrderMatch(ownerId, productIds) {
  return ownerItemMatch(ownerId, productIds);
}

function mapOrderForOwner(order, ownerId) {
  const items = order.items
    .filter((item) => isShopOwnerOrderItem(item, ownerId))
    .map((item) => ({
      id: idString(item._id),
      productId: idString(item.product?._id || item.product),
      title: item.title,
      quantity: item.quantity || item.qty || 1,
      price: item.price,
      image: item.image || '',
      status: normalizedStatus(item, order.status),
      estimatedDeliveryAt: item.estimatedDeliveryAt || null,
    }));

  if (!items.length) return null;

  return {
    id: idString(order._id),
    orderNumber: `BC-${idString(order._id).slice(-8).toUpperCase()}`,
    status: order.status,
    paymentStatus: order.paymentStatus,
    currency: order.currency,
    subtotal: Number(items.reduce((sum, item) => sum + item.price * item.quantity, 0).toFixed(2)),
    createdAt: order.createdAt,
    customer: order.user
      ? {
          name: order.user.name || order.shippingAddress?.fullName || 'Customer',
          phone: order.shippingAddress?.phone || order.user.phone || '',
          email: order.user.email || '',
        }
      : {
          name: order.shippingAddress?.fullName || 'Customer',
          phone: order.shippingAddress?.phone || '',
          email: '',
        },
    shippingAddress: order.shippingAddress,
    specialNotes: order.specialNotes,
    items,
  };
}

async function getOwnerProductIds(ownerId) {
  const products = await Product.find({ shopOwner: ownerId }).select('_id').lean();
  return products.map((product) => product._id);
}

async function loadOrders(ownerId, productIds, { skip = 0, limit = 20 } = {}) {
  return Order.find(ownerOrderMatch(ownerId, productIds))
    .populate('user', 'name email phone')
    .populate('items.product', 'shopOwner')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);
}

function formatSalesChart(dailySales) {
  const firstDay = new Date();
  firstDay.setUTCHours(0, 0, 0, 0);
  firstDay.setUTCDate(firstDay.getUTCDate() - 6);

  const salesByDate = new Map(dailySales.map((entry) => [entry._id, entry.sales]));
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(firstDay);
    date.setUTCDate(firstDay.getUTCDate() + index);
    const key = date.toISOString().slice(0, 10);
    return {
      date: key,
      label: date.toLocaleDateString('en', { weekday: 'short', timeZone: 'UTC' }),
      sales: Number((salesByDate.get(key) || 0).toFixed(2)),
    };
  });
}

export class ShopOwnerOrderService {
  static async getReports(ownerId, { from, to }) {
    const productIds = await getOwnerProductIds(ownerId);
    const startDate = new Date(from);
    const endDate = new Date(to);
    startDate.setUTCHours(0, 0, 0, 0);
    endDate.setUTCHours(23, 59, 59, 999);

    const result = await Order.aggregate([
      {
        $match: {
          ...ownerOrderMatch(ownerId, productIds),
          createdAt: { $gte: startDate, $lte: endDate },
          status: { $ne: ORDER_STATUS.CANCELLED },
        },
      },
      { $unwind: '$items' },
      {
        $match: {
          ...ownerItemMatch(ownerId, productIds),
          'items.ownerStatus': { $ne: ORDER_STATUS.CANCELLED },
        },
      },
      {
        $project: {
          orderId: '$_id',
          productId: '$items.product',
          title: '$items.title',
          quantity: { $ifNull: ['$items.quantity', { $ifNull: ['$items.qty', 1] }] },
          sales: {
            $multiply: [
              { $ifNull: ['$items.price', 0] },
              { $ifNull: ['$items.quantity', { $ifNull: ['$items.qty', 1] }] },
            ],
          },
          createdAt: 1,
        },
      },
      {
        $facet: {
          summary: [
            {
              $group: {
                _id: null,
                totalSales: { $sum: '$sales' },
                totalItems: { $sum: '$quantity' },
                orders: { $addToSet: '$orderId' },
              },
            },
            {
              $project: {
                _id: 0,
                totalSales: 1,
                totalItems: 1,
                totalOrders: { $size: '$orders' },
              },
            },
          ],
          dailySales: [
            {
              $group: {
                _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
                sales: { $sum: '$sales' },
                totalItems: { $sum: '$quantity' },
                orders: { $addToSet: '$orderId' },
              },
            },
            {
              $project: {
                _id: 0,
                date: '$_id',
                sales: 1,
                totalItems: 1,
                totalOrders: { $size: '$orders' },
              },
            },
            { $sort: { date: 1 } },
          ],
          bestSellers: [
            {
              $group: {
                _id: { productId: '$productId', title: '$title' },
                quantity: { $sum: '$quantity' },
                sales: { $sum: '$sales' },
              },
            },
            { $sort: { quantity: -1, sales: -1 } },
            { $limit: 10 },
            {
              $project: {
                _id: 0,
                productId: '$_id.productId',
                title: '$_id.title',
                quantity: 1,
                sales: 1,
              },
            },
          ],
        },
      },
    ]);

    const report = result[0] || {};
    const summary = report.summary?.[0] || { totalSales: 0, totalItems: 0, totalOrders: 0 };
    return {
      from: startDate.toISOString().slice(0, 10),
      to: endDate.toISOString().slice(0, 10),
      summary: {
        totalSales: Number(summary.totalSales.toFixed(2)),
        totalItems: summary.totalItems,
        totalOrders: summary.totalOrders,
      },
      dailySales: report.dailySales || [],
      bestSellers: (report.bestSellers || []).map((product) => ({
        ...product,
        productId: idString(product.productId),
        sales: Number(product.sales.toFixed(2)),
      })),
    };
  }

  static async getOrders(ownerId, { page = 1, limit = 20 } = {}) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const productIds = await getOwnerProductIds(ownerId);
    const filter = ownerOrderMatch(ownerId, productIds);
    const [orders, totalItems] = await Promise.all([
      loadOrders(ownerId, productIds, {
        skip: (safePage - 1) * safeLimit,
        limit: safeLimit,
      }),
      Order.countDocuments(filter),
    ]);

    return {
      orders: orders.map((order) => mapOrderForOwner(order, ownerId)).filter(Boolean),
      pagination: {
        page: safePage,
        limit: safeLimit,
        total: totalItems,
        totalPages: Math.ceil(totalItems / safeLimit),
      },
    };
  }

  static async getDashboard(ownerId) {
    const productIds = await getOwnerProductIds(ownerId);
    const ownedItems = ownerItemMatch(ownerId, productIds);
    const salesStartDate = new Date();
    salesStartDate.setUTCHours(0, 0, 0, 0);
    salesStartDate.setUTCDate(salesStartDate.getUTCDate() - 6);
    const orderPipeline = [
      { $match: ownerOrderMatch(ownerId, productIds) },
      { $unwind: '$items' },
      { $match: ownedItems },
      {
        $group: {
          _id: '$_id',
          createdAt: { $first: '$createdAt' },
          status: { $first: '$status' },
          sales: {
            $sum: {
              $multiply: [
                { $ifNull: ['$items.price', 0] },
                { $ifNull: ['$items.quantity', { $ifNull: ['$items.qty', 1] }] },
              ],
            },
          },
        },
      },
      {
        $facet: {
          summary: [
            {
              $group: {
                _id: null,
                totalOrders: { $sum: 1 },
                pendingOrders: {
                  $sum: {
                    $cond: [
                      { $in: ['$status', [ORDER_STATUS.PENDING, 'processing']] },
                      1,
                      0,
                    ],
                  },
                },
                totalSales: {
                  $sum: {
                    $cond: [{ $ne: ['$status', ORDER_STATUS.CANCELLED] }, '$sales', 0],
                  },
                },
              },
            },
          ],
          dailySales: [
            {
              $match: {
                status: { $ne: ORDER_STATUS.CANCELLED },
                createdAt: { $gte: salesStartDate },
              },
            },
            {
              $group: {
                _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
                sales: { $sum: '$sales' },
              },
            },
            { $sort: { _id: 1 } },
          ],
        },
      },
    ];

    const [productCount, lowStockCount, orderStats, recent] = await Promise.all([
      Product.countDocuments({ shopOwner: ownerId }),
      Product.countDocuments({ shopOwner: ownerId, stock: { $lte: 5 } }),
      Order.aggregate(orderPipeline),
      this.getOrders(ownerId, { page: 1, limit: 5 }),
    ]);
    const stats = orderStats[0]?.summary[0] || {
      totalOrders: 0,
      pendingOrders: 0,
      totalSales: 0,
    };

    return {
      stats: {
        totalProducts: productCount,
        totalOrders: stats.totalOrders,
        pendingOrders: stats.pendingOrders,
        totalSales: Number(stats.totalSales.toFixed(2)),
        lowStockCount,
      },
      salesByDay: formatSalesChart(orderStats[0]?.dailySales || []),
      recentOrders: recent.orders,
    };
  }

  static async updateItemStatus(ownerId, orderId, itemId, status, estimatedDeliveryAt) {
    if (!mongoose.isValidObjectId(orderId) || !mongoose.isValidObjectId(itemId)) {
      throw new ApiError(404, 'Order item not found');
    }

    const order = await Order.findById(orderId)
      .populate('user', 'name email phone')
      .populate('items.product', 'shopOwner');
    if (!order) throw new ApiError(404, 'Order item not found');

    const item = order.items.id(itemId);
    if (!item || !isShopOwnerOrderItem(item, ownerId)) {
      throw new ApiError(404, 'Order item not found');
    }

    const currentStatus = normalizedStatus(item, order.status);
    if (status && status !== currentStatus && !nextStatuses[currentStatus]?.includes(status)) {
      throw new ApiError(400, `Cannot change order item status from ${currentStatus} to ${status}`);
    }

    if (status) {
      item.ownerStatus = status;
      if (order.items.every((orderItem) => isShopOwnerOrderItem(orderItem, ownerId))) {
        order.status = status;
      }
    }
    if (estimatedDeliveryAt !== undefined) {
      item.estimatedDeliveryAt = estimatedDeliveryAt;
    }
    await order.save();
    return mapOrderForOwner(order, ownerId);
  }
}
