import { jest } from '@jest/globals';
import { User } from '../src/modules/users/user.model.js';
import { Product } from '../src/modules/products/product.model.js';
import { AuditLog } from '../src/modules/admin/auditLog.model.js';
import { Complaint } from '../src/modules/complaints/complaint.model.js';
import { ShopWarning } from '../src/modules/complaints/shopWarning.model.js';
import { Deal } from '../src/modules/deals/deal.model.js';
import { ShopOwnerService } from '../src/modules/shop-owner/shop-owner.service.js';
import { ComplaintService } from '../src/modules/complaints/complaint.service.js';
import {
  complaintShopActionSchema,
  createComplaintSchema,
  issueWarningSchema,
} from '../src/modules/complaints/complaint.validation.js';

describe('Complaints & Shop Moderation', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('validates complaint submission, warnings, and shop actions', () => {
    expect(
      createComplaintSchema.validate({
        shopName: 'Sweet Crumb Bakery',
        category: 'quality',
        subject: 'Cake arrived melted',
        description: 'The frosting was completely melted on arrival.',
      }).error
    ).toBeUndefined();

    expect(
      createComplaintSchema.validate({
        shopName: 'S',
        subject: 'Hi',
        description: 'short',
      }).error
    ).toBeDefined();

    expect(
      issueWarningSchema.validate({
        severity: 'warning',
        title: 'Packaging quality warning',
        message: 'Please improve chilled packaging for summer deliveries.',
      }).error
    ).toBeUndefined();

    expect(
      complaintShopActionSchema.validate({
        action: 'suspend',
        reason: 'Repeated unresolved hygiene complaints',
      }).error
    ).toBeUndefined();

    expect(
      complaintShopActionSchema.validate({
        action: 'invalid_action',
      }).error
    ).toBeDefined();
  });

  it('hides shop products on suspend and unhides them on reactivate', async () => {
    const fakeShopOwner = {
      _id: 'shop-1',
      name: 'Baker Ali',
      email: 'ali@shop.com',
      role: 'shop_owner',
      shop: { name: 'Ali Bakes', status: 'suspended', suspensionReason: 'Complaints' },
    };

    jest.spyOn(User, 'findOneAndUpdate').mockResolvedValue(fakeShopOwner);
    const productUpdateSpy = jest.spyOn(Product, 'updateMany').mockResolvedValue({ modifiedCount: 2 });
    jest.spyOn(AuditLog, 'create').mockResolvedValue({});

    await ShopOwnerService.updateStatus(
      'shop-1',
      { status: 'suspended', reason: 'Complaints' },
      { name: 'Main Admin', email: 'admin@bakery.com' }
    );
    expect(productUpdateSpy).toHaveBeenCalledWith(
      { shopOwner: 'shop-1' },
      { $set: { isHidden: true } }
    );

    await ShopOwnerService.updateStatus(
      'shop-1',
      { status: 'approved', reason: '' },
      { name: 'Main Admin', email: 'admin@bakery.com' }
    );
    expect(productUpdateSpy).toHaveBeenLastCalledWith(
      { shopOwner: 'shop-1' },
      { $set: { isHidden: false } }
    );
  });

  it('issues warning to linked shop owner from a complaint', async () => {
    const complaintDoc = {
      _id: 'comp-1',
      shopOwner: 'shop-1',
      shopName: 'Ali Bakes',
      status: 'open',
      actionTaken: 'none',
      save: jest.fn().mockResolvedValue(undefined),
    };
    const shopOwnerDoc = {
      _id: 'shop-1',
      name: 'Baker Ali',
      shop: { name: 'Ali Bakes', status: 'approved' },
    };
    const createdWarning = {
      _id: 'warn-1',
      severity: 'warning',
      title: 'Quality check',
      message: 'Please address freshness complaints.',
    };

    complaintDoc.populate = jest.fn().mockReturnValue({
      lean: jest.fn().mockResolvedValue({
        ...complaintDoc,
        status: 'under_review',
        actionTaken: 'warning_issued',
      }),
    });
    jest.spyOn(Complaint, 'findById').mockImplementation((id) => {
      if (id === 'comp-1') {
        return complaintDoc;
      }
      return null;
    });
    jest.spyOn(User, 'findOne').mockResolvedValue(shopOwnerDoc);
    jest.spyOn(ShopWarning, 'create').mockResolvedValue(createdWarning);
    jest.spyOn(AuditLog, 'create').mockResolvedValue({});

    const result = await ComplaintService.issueWarning(
      'comp-1',
      {
        severity: 'warning',
        title: 'Quality check',
        message: 'Please address freshness complaints.',
        resolveComplaint: false,
      },
      { _id: 'admin-1', name: 'Main Admin', email: 'admin@bakery.com' }
    );

    expect(ShopWarning.create).toHaveBeenCalledWith(
      expect.objectContaining({
        shopOwner: 'shop-1',
        complaint: 'comp-1',
        severity: 'warning',
      })
    );
    expect(complaintDoc.actionTaken).toBe('warning_issued');
    expect(complaintDoc.status).toBe('under_review');
    expect(complaintDoc.save).toHaveBeenCalledTimes(1);
    expect(result.warning).toEqual(createdWarning);
  });

  it('deletes shop owner, products, and warnings when deleting a shop', async () => {
    const shopOwnerDoc = {
      _id: 'shop-99',
      name: 'Bad Baker',
      email: 'bad@shop.com',
      shop: { name: 'Bad Bakes' },
    };
    jest.spyOn(User, 'findOne').mockResolvedValue(shopOwnerDoc);
    const delProducts = jest.spyOn(Product, 'deleteMany').mockResolvedValue({});
    const delWarnings = jest.spyOn(ShopWarning, 'deleteMany').mockResolvedValue({});
    const delDeals = jest.spyOn(Deal, 'deleteMany').mockResolvedValue({});
    const delUser = jest.spyOn(User, 'deleteOne').mockResolvedValue({});
    jest.spyOn(AuditLog, 'create').mockResolvedValue({});

    const res = await ShopOwnerService.deleteShop('shop-99', {
      name: 'Main Admin',
      email: 'admin@bakery.com',
    });

    expect(delProducts).toHaveBeenCalledWith({ shopOwner: 'shop-99' });
    expect(delWarnings).toHaveBeenCalledWith({ shopOwner: 'shop-99' });
    expect(delDeals).toHaveBeenCalledWith({ shopOwner: 'shop-99' });
    expect(delUser).toHaveBeenCalledWith({ _id: 'shop-99' });
    expect(res).toEqual({ id: 'shop-99', shopName: 'Bad Bakes' });
  });
});
