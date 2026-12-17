import { Deal } from './deal.model.js';
import { AuditLog } from '../admin/auditLog.model.js';
import { ApiError } from '../../utils/ApiError.js';

function computeBadgeText({ discountType, discountValue, badgeText }) {
  if (badgeText && badgeText.trim()) return badgeText.trim();
  if (discountType === 'free_delivery') return 'FREE DELIVERY';
  if (discountType === 'fixed') return `Rs. ${Math.round(discountValue || 0)} OFF`;
  return `${Math.round(discountValue || 0)}% OFF`;
}

function normalizeDealPayload(data) {
  const discountType = data.discountType || 'percentage';
  let discountValue = Number(data.discountValue || 0);
  if (discountType === 'percentage' && discountValue > 100) {
    discountValue = 100;
  }
  if (discountType === 'free_delivery') {
    discountValue = 0;
  }

  return {
    title: data.title,
    description: data.description || '',
    eventTag: data.eventTag || 'Special Offer',
    promoCode: (data.promoCode || '').trim().toUpperCase(),
    discountType,
    discountValue,
    badgeText: computeBadgeText({
      discountType,
      discountValue,
      badgeText: data.badgeText,
    }),
    minOrderAmount: Number(data.minOrderAmount || 0),
    category: data.category || 'All',
    image: data.image || '',
    startsAt: data.startsAt ? new Date(data.startsAt) : null,
    expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
    isActive: data.isActive !== false,
  };
}

export class DealService {
  static async getPublicActiveDeals(query = {}) {
    const now = new Date();
    const filter = {
      isActive: true,
      $and: [
        { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
        { $or: [{ expiresAt: null }, { expiresAt: { $gte: now } }] },
      ],
    };

    if (query.event && query.event !== 'All') {
      filter.eventTag = query.event;
    }
    if (query.category && query.category !== 'All') {
      filter.category = query.category;
    }

    const deals = await Deal.find(filter)
      .populate('shopOwner', 'shop.status shop.name')
      .sort({ createdAt: -1 })
      .lean();

    // Hide deals belonging to suspended/rejected/deleted shop owners
    return deals
      .filter((d) => {
        if (d.createdByRole === 'shop_owner') {
          return d.shopOwner && d.shopOwner.shop?.status === 'approved';
        }
        return true;
      })
      .map((d) => ({
        _id: String(d._id),
        title: d.title,
        description: d.description,
        eventTag: d.eventTag,
        promoCode: d.promoCode,
        discountType: d.discountType,
        discountValue: d.discountValue,
        badgeText: d.badgeText,
        minOrderAmount: d.minOrderAmount,
        category: d.category,
        image: d.image || '',
        shopOwnerId: d.shopOwner ? String(d.shopOwner._id) : null,
        shopName: d.shopOwner?.shop?.name || d.shopName || 'BakeHouse Official',
        createdByRole: d.createdByRole,
        startsAt: d.startsAt,
        expiresAt: d.expiresAt,
        createdAt: d.createdAt,
      }));
  }

  static async getAdminDeals({ source = 'all', status = 'all' } = {}) {
    const filter = {};
    if (source === 'admin' || source === 'shop_owner') {
      filter.createdByRole = source;
    }
    if (status === 'active') filter.isActive = true;
    if (status === 'inactive') filter.isActive = false;

    return Deal.find(filter)
      .populate('shopOwner', 'name email shop.name shop.status')
      .sort({ createdAt: -1 })
      .lean();
  }

  static async createAdminDeal(adminUser, data) {
    const payload = normalizeDealPayload(data);
    const deal = await Deal.create({
      ...payload,
      shopOwner: null,
      shopName: 'BakeHouse Official',
      createdBy: adminUser._id,
      createdByRole: 'admin',
    });

    await AuditLog.create({
      adminName: adminUser.name || 'Administrator',
      adminEmail: adminUser.email || 'admin@bakery.com',
      action: `Created special deal "${deal.title}" (${deal.eventTag})`,
      resourceType: 'settings',
      resourceId: String(deal._id),
      metadata: { promoCode: deal.promoCode, eventTag: deal.eventTag },
    });

    return deal;
  }

  static async updateAdminDeal(dealId, adminUser, data) {
    const payload = normalizeDealPayload(data);
    const deal = await Deal.findByIdAndUpdate(dealId, payload, {
      new: true,
      runValidators: true,
    });
    if (!deal) throw new ApiError(404, 'Deal not found');

    await AuditLog.create({
      adminName: adminUser.name || 'Administrator',
      adminEmail: adminUser.email || 'admin@bakery.com',
      action: `Updated special deal "${deal.title}"`,
      resourceType: 'settings',
      resourceId: String(deal._id),
    });

    return deal;
  }

  static async toggleAdminDeal(dealId, adminUser) {
    const deal = await Deal.findById(dealId);
    if (!deal) throw new ApiError(404, 'Deal not found');
    deal.isActive = !deal.isActive;
    await deal.save();

    await AuditLog.create({
      adminName: adminUser.name || 'Administrator',
      adminEmail: adminUser.email || 'admin@bakery.com',
      action: `${deal.isActive ? 'Activated' : 'Paused'} special deal "${deal.title}"`,
      resourceType: 'settings',
      resourceId: String(deal._id),
    });

    return deal;
  }

  static async deleteAdminDeal(dealId, adminUser) {
    const deal = await Deal.findByIdAndDelete(dealId);
    if (!deal) throw new ApiError(404, 'Deal not found');

    await AuditLog.create({
      adminName: adminUser.name || 'Administrator',
      adminEmail: adminUser.email || 'admin@bakery.com',
      action: `Deleted special deal "${deal.title}"`,
      resourceType: 'settings',
      resourceId: String(dealId),
    });
  }

  static async getShopOwnerDeals(shopOwnerId) {
    return Deal.find({ shopOwner: shopOwnerId, createdByRole: 'shop_owner' })
      .sort({ createdAt: -1 })
      .lean();
  }

  static async createShopOwnerDeal(shopOwnerUser, data) {
    const payload = normalizeDealPayload(data);
    return Deal.create({
      ...payload,
      shopOwner: shopOwnerUser._id,
      shopName: shopOwnerUser.shop?.name || shopOwnerUser.name,
      createdBy: shopOwnerUser._id,
      createdByRole: 'shop_owner',
    });
  }

  static async updateShopOwnerDeal(dealId, shopOwnerUser, data) {
    const payload = normalizeDealPayload(data);
    const deal = await Deal.findOneAndUpdate(
      { _id: dealId, shopOwner: shopOwnerUser._id, createdByRole: 'shop_owner' },
      { ...payload, shopName: shopOwnerUser.shop?.name || shopOwnerUser.name },
      { new: true, runValidators: true }
    );
    if (!deal) throw new ApiError(404, 'Deal not found');
    return deal;
  }

  static async toggleShopOwnerDeal(dealId, shopOwnerId) {
    const deal = await Deal.findOne({
      _id: dealId,
      shopOwner: shopOwnerId,
      createdByRole: 'shop_owner',
    });
    if (!deal) throw new ApiError(404, 'Deal not found');
    deal.isActive = !deal.isActive;
    await deal.save();
    return deal;
  }

  static async deleteShopOwnerDeal(dealId, shopOwnerId) {
    const deal = await Deal.findOneAndDelete({
      _id: dealId,
      shopOwner: shopOwnerId,
      createdByRole: 'shop_owner',
    });
    if (!deal) throw new ApiError(404, 'Deal not found');
  }
}
