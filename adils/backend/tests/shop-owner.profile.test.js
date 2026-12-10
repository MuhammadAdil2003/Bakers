import { jest } from '@jest/globals';
import { User } from '../src/modules/users/user.model.js';
import { ShopOwnerService } from '../src/modules/shop-owner/shop-owner.service.js';

describe('Shop owner profile and settings', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('updates only owner-editable profile fields and preserves approval status', async () => {
    const user = {
      name: 'Old Owner',
      phone: '123456789',
      shop: {
        name: 'Old Shop',
        address: 'Old address',
        description: '',
        logo: '',
        status: 'approved',
        rejectionReason: '',
      },
      save: jest.fn().mockResolvedValue(undefined),
      toObject() {
        return { name: this.name, phone: this.phone, shop: { ...this.shop } };
      },
    };
    jest.spyOn(User, 'findOne').mockResolvedValue(user);

    const updated = await ShopOwnerService.updateProfile('owner-id', {
      name: 'Taylor Baker',
      phone: '987654321',
      shopName: 'Taylor Cakes',
      address: '12 Baker Street',
      description: 'Small batch cakes',
    }, '/uploads/new-logo.png');

    expect(user.name).toBe('Taylor Baker');
    expect(user.shop.name).toBe('Taylor Cakes');
    expect(user.shop.logo).toBe('/uploads/new-logo.png');
    expect(user.shop.status).toBe('approved');
    expect(updated.shop.status).toBe('approved');
    expect(user.save).toHaveBeenCalledTimes(1);
  });

  it('requires the current password before saving a new one', async () => {
    const user = {
      comparePassword: jest.fn().mockResolvedValue(false),
      save: jest.fn(),
    };
    const query = { select: jest.fn().mockResolvedValue(user) };
    jest.spyOn(User, 'findOne').mockReturnValue(query);

    await expect(ShopOwnerService.changePassword('owner-id', {
      currentPassword: 'wrong-password',
      newPassword: 'a-new-password',
    })).rejects.toMatchObject({ statusCode: 400 });

    expect(query.select).toHaveBeenCalledWith('+password');
    expect(user.save).not.toHaveBeenCalled();
  });
});
