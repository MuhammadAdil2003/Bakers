import { jest } from '@jest/globals';
import { Deal } from '../src/modules/deals/deal.model.js';
import { AuditLog } from '../src/modules/admin/auditLog.model.js';
import { DealService } from '../src/modules/deals/deal.service.js';
import { upsertDealSchema } from '../src/modules/deals/deal.validation.js';

describe('Special Deals & Event Discounts', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('validates deal payloads with optional image and without eventTag', () => {
    expect(
      upsertDealSchema.validate({
        title: 'Special Family Dessert Box',
        promoCode: 'sweet25',
        discountType: 'percentage',
        discountValue: 25,
        category: 'Pastries',
        image: 'https://example.com/box.jpg',
      }).error
    ).toBeUndefined();

    expect(
      upsertDealSchema.validate({
        title: 'Hi',
        discountType: 'invalid',
      }).error
    ).toBeDefined();
  });

  it('creates an Admin deal with auto-computed badge and uppercase promo code', async () => {
    const created = {
      _id: 'deal-1',
      title: 'Wedding Tiered Cake Offer',
      eventTag: 'Wedding',
      promoCode: 'WED15',
      badgeText: '15% OFF',
      createdByRole: 'admin',
    };
    const createSpy = jest.spyOn(Deal, 'create').mockResolvedValue(created);
    jest.spyOn(AuditLog, 'create').mockResolvedValue({});

    const res = await DealService.createAdminDeal(
      { _id: 'admin-1', name: 'Admin Baker', email: 'admin@bakery.com' },
      {
        title: 'Wedding Tiered Cake Offer',
        eventTag: 'Wedding',
        promoCode: 'wed15',
        discountType: 'percentage',
        discountValue: 15,
      }
    );

    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        promoCode: 'WED15',
        badgeText: '15% OFF',
        shopOwner: null,
        shopName: 'BakeHouse Official',
        createdByRole: 'admin',
      })
    );
    expect(res).toEqual(created);
  });

  it('creates a Shop Owner deal scoped to that shop', async () => {
    const createSpy = jest.spyOn(Deal, 'create').mockResolvedValue({ _id: 'deal-2' });

    await DealService.createShopOwnerDeal(
      { _id: 'shop-1', name: 'Ali', shop: { name: 'Ali Bakes' } },
      {
        title: 'Weekend Brownie Deal',
        eventTag: 'Weekend Special',
        promoCode: 'BROWNIE200',
        discountType: 'fixed',
        discountValue: 200,
      }
    );

    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        badgeText: 'Rs. 200 OFF',
        shopOwner: 'shop-1',
        shopName: 'Ali Bakes',
        createdByRole: 'shop_owner',
      })
    );
  });

  it('filters out deals from suspended or unapproved shop owners in public listing', async () => {
    const docs = [
      {
        _id: 'd1',
        title: 'Admin Eid Sale',
        eventTag: 'Eid',
        promoCode: 'EID20',
        discountType: 'percentage',
        discountValue: 20,
        badgeText: '20% OFF',
        minOrderAmount: 0,
        category: 'All',
        shopOwner: null,
        shopName: 'BakeHouse Official',
        createdByRole: 'admin',
      },
      {
        _id: 'd2',
        title: 'Approved Shop Deal',
        eventTag: 'Birthday',
        promoCode: 'BDAY10',
        discountType: 'percentage',
        discountValue: 10,
        badgeText: '10% OFF',
        minOrderAmount: 0,
        category: 'Cakes',
        shopOwner: { _id: 's1', shop: { status: 'approved', name: 'Mir Bakers' } },
        shopName: 'Mir Bakers',
        createdByRole: 'shop_owner',
      },
      {
        _id: 'd3',
        title: 'Suspended Shop Deal',
        eventTag: 'Birthday',
        promoCode: 'OLD',
        discountType: 'percentage',
        discountValue: 10,
        badgeText: '10% OFF',
        minOrderAmount: 0,
        category: 'Cakes',
        shopOwner: { _id: 's2', shop: { status: 'suspended', name: 'Bad Bakers' } },
        shopName: 'Bad Bakers',
        createdByRole: 'shop_owner',
      },
    ];

    const leanMock = jest.fn().mockResolvedValue(docs);
    const sortMock = jest.fn().mockReturnValue({ lean: leanMock });
    const populateMock = jest.fn().mockReturnValue({ sort: sortMock });
    jest.spyOn(Deal, 'find').mockReturnValue({ populate: populateMock });

    const active = await DealService.getPublicActiveDeals();
    expect(active.map((d) => d._id)).toEqual(['d1', 'd2']);
  });
});
