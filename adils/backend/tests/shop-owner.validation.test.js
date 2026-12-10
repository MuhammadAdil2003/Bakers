import { jest } from '@jest/globals';
import {
  changeShopOwnerPasswordSchema,
  registerShopOwnerSchema,
  updateShopOwnerProfileSchema,
  updateShopStatusSchema,
} from '../src/modules/shop-owner/shop-owner.validation.js';
import { shopOwnerReportQuerySchema } from '../src/modules/shop-owner/shop-owner.orders.validation.js';
import {
  requireApprovedShopOwner,
  requireShopOwner,
} from '../src/modules/shop-owner/shop-owner.middleware.js';

describe('Shop owner validation', () => {
  const registration = {
    name: 'Taylor Baker',
    email: 'TAYLOR@example.com',
    password: 'secure-password',
    phone: '+44123456789',
    shopName: 'Taylor Cakes',
    address: '12 Baker Street, London',
    description: 'Small batch cakes',
  };

  it('accepts shop details and normalizes the email', () => {
    const result = registerShopOwnerSchema.validate(registration);
    expect(result.error).toBeUndefined();
    expect(result.value.email).toBe('taylor@example.com');
  });

  it('rejects attempts to choose a role or approval status', () => {
    const result = registerShopOwnerSchema.validate({
      ...registration,
      role: 'admin',
      shop: { status: 'approved' },
    });
    expect(result.error).toBeDefined();
  });

  it('requires a reason when rejecting a shop request', () => {
    expect(updateShopStatusSchema.validate({ status: 'rejected' }).error).toBeDefined();
    expect(
      updateShopStatusSchema.validate({ status: 'rejected', reason: 'Incomplete application' }).error
    ).toBeUndefined();
  });

  it('only accepts editable shop profile fields and validates password updates', () => {
    const profile = {
      name: 'Taylor Baker',
      phone: '+44123456789',
      shopName: 'Taylor Cakes',
      address: '12 Baker Street, London',
      description: 'Small batch cakes',
    };
    expect(updateShopOwnerProfileSchema.validate(profile).error).toBeUndefined();
    expect(updateShopOwnerProfileSchema.validate({ ...profile, role: 'admin' }).error).toBeDefined();
    expect(changeShopOwnerPasswordSchema.validate({
      currentPassword: 'old-password',
      newPassword: 'new-password',
    }).error).toBeUndefined();
    expect(changeShopOwnerPasswordSchema.validate({
      currentPassword: 'old-password',
      newPassword: 'short',
    }).error).toBeDefined();
  });

  it('validates report date ranges', () => {
    expect(shopOwnerReportQuerySchema.validate({ from: '2026-01-01', to: '2026-01-31' }).error).toBeUndefined();
    expect(shopOwnerReportQuerySchema.validate({ from: '2026-02-01', to: '2026-01-31' }).error).toBeDefined();
  });

  it('blocks unapproved owners from protected shop operations', () => {
    const next = jest.fn();
    requireApprovedShopOwner({ user: { shop: { status: 'pending' } } }, {}, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
  });

  it('rejects non-owner identities from owner routes', () => {
    const next = jest.fn();
    requireShopOwner({ user: { role: 'admin' } }, {}, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
  });
});
