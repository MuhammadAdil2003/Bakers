import { jest } from '@jest/globals';
import { User } from '../src/modules/users/user.model.js';
import { Cart } from '../src/modules/cart/cart.model.js';
import { UserService } from '../src/modules/users/user.service.js';
import {
  changeUserPasswordSchema,
  deleteUserAccountSchema,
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

  it('updates the phone and stores only encrypted CNIC data', async () => {
    const user = {
      phone: '',
      cnicEncrypted: undefined,
      save: jest.fn().mockResolvedValue(undefined),
    };
    const query = { select: jest.fn().mockResolvedValue(user) };
    jest.spyOn(User, 'findById').mockReturnValue(query);

    const result = await UserService.updatePaymentDetails('customer-id', {
      phone: '+92 300 1234567',
      cnic: '12345-1234567-1',
    });

    expect(user.phone).toBe('+92 300 1234567');
    expect(user.cnicEncrypted).not.toContain('1234512345671');
    expect(result).toEqual({ phone: '+92 300 1234567', cnicLast4: '5671' });
    expect(user.save).toHaveBeenCalledTimes(1);
  });

  it('requires password confirmation when deleting an account', () => {
    expect(deleteUserAccountSchema.validate({ password: 'my-password' }).error).toBeUndefined();
    expect(deleteUserAccountSchema.validate({}).error).toBeDefined();
    expect(deleteUserAccountSchema.validate({ password: 'my-password', extra: true }).error).toBeDefined();
  });

  it('rejects account deletion when the password is incorrect', async () => {
    const user = {
      _id: 'customer-id',
      comparePassword: jest.fn().mockResolvedValue(false),
    };
    const query = { select: jest.fn().mockResolvedValue(user) };
    jest.spyOn(User, 'findById').mockReturnValue(query);
    const deleteCartSpy = jest.spyOn(Cart, 'deleteOne').mockResolvedValue({});
    const deleteUserSpy = jest.spyOn(User, 'findByIdAndDelete').mockResolvedValue(user);

    await expect(UserService.deleteAccount('customer-id', {
      password: 'wrong-password',
    })).rejects.toMatchObject({ statusCode: 400 });

    expect(deleteCartSpy).not.toHaveBeenCalled();
    expect(deleteUserSpy).not.toHaveBeenCalled();
  });

  it('deletes cart and user record after verifying the password', async () => {
    const user = {
      _id: 'customer-id',
      comparePassword: jest.fn().mockResolvedValue(true),
    };
    const query = { select: jest.fn().mockResolvedValue(user) };
    jest.spyOn(User, 'findById').mockReturnValue(query);
    const deleteCartSpy = jest.spyOn(Cart, 'deleteOne').mockResolvedValue({});
    const deleteUserSpy = jest.spyOn(User, 'findByIdAndDelete').mockResolvedValue(user);

    await UserService.deleteAccount('customer-id', {
      password: 'correct-password',
    });

    expect(deleteCartSpy).toHaveBeenCalledWith({ user: 'customer-id' });
    expect(deleteUserSpy).toHaveBeenCalledWith('customer-id');
  });
});
