import { jest } from '@jest/globals';
import { User } from '../src/modules/users/user.model.js';
import { UserService } from '../src/modules/users/user.service.js';
import {
  changeUserPasswordSchema,
  updateUserPaymentDetailsSchema,
} from '../src/modules/users/user.validation.js';

describe('Customer profile security', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('requires a current password and an 8-character new password', () => {
    expect(changeUserPasswordSchema.validate({
      currentPassword: 'current-password',
      newPassword: 'new-password',
    }).error).toBeUndefined();
    expect(changeUserPasswordSchema.validate({
      currentPassword: 'current-password',
      newPassword: 'short',
    }).error).toBeDefined();
    expect(changeUserPasswordSchema.validate({
      currentPassword: 'current-password',
      newPassword: 'new-password',
      role: 'admin',
    }).error).toBeDefined();
  });

  it('rejects a password change when the current password is incorrect', async () => {
    const user = {
      comparePassword: jest.fn().mockResolvedValue(false),
      save: jest.fn(),
    };
    const query = { select: jest.fn().mockResolvedValue(user) };
    jest.spyOn(User, 'findById').mockReturnValue(query);

    await expect(UserService.changePassword('customer-id', {
      currentPassword: 'wrong-password',
      newPassword: 'new-password',
    })).rejects.toMatchObject({ statusCode: 400 });

    expect(query.select).toHaveBeenCalledWith('+password');
    expect(user.save).not.toHaveBeenCalled();
  });

  it('saves the new password only after verifying the current password', async () => {
    const user = {
      comparePassword: jest.fn().mockResolvedValue(true),
      save: jest.fn().mockResolvedValue(undefined),
    };
    const query = { select: jest.fn().mockResolvedValue(user) };
    jest.spyOn(User, 'findById').mockReturnValue(query);

    await UserService.changePassword('customer-id', {
      currentPassword: 'current-password',
      newPassword: 'new-password',
    });

    expect(user.password).toBe('new-password');
    expect(user.save).toHaveBeenCalledTimes(1);
  });

  it('validates phone number and optional Pakistan CNIC payment details', () => {
    expect(updateUserPaymentDetailsSchema.validate({
      phone: '+92 300 1234567',
      cnic: '12345-1234567-1',
    }).error).toBeUndefined();
    expect(updateUserPaymentDetailsSchema.validate({
      phone: '03001234567',
      cnic: '',
    }).error).toBeUndefined();
    expect(updateUserPaymentDetailsSchema.validate({
      phone: '123',
      cnic: '12345-1234567',
    }).error).toBeDefined();
  });
});
