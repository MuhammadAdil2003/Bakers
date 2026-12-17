import { jest } from '@jest/globals';
import { User } from '../src/modules/users/user.model.js';
import { AuditLog } from '../src/modules/admin/auditLog.model.js';
import { AdminService } from '../src/modules/admin/admin.service.js';

describe('Admin profile management', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('updates admin name, phone, and avatarUrl', async () => {
    const adminDoc = {
      _id: 'admin-1',
      name: 'Old Admin',
      email: 'admin@bakery.com',
      phone: '',
      avatarUrl: '',
      role: 'admin',
      save: jest.fn().mockResolvedValue(undefined),
      toObject() {
        return {
          _id: this._id,
          name: this.name,
          email: this.email,
          phone: this.phone,
          avatarUrl: this.avatarUrl,
          role: this.role,
        };
      },
    };

    jest.spyOn(User, 'findById').mockResolvedValue(adminDoc);
    jest.spyOn(AuditLog, 'create').mockResolvedValue({});

    const updated = await AdminService.updateProfile('admin-1', {
      name: 'Muhammad Adil',
      phone: '+92 300 1234567',
      avatar: 'https://example.com/avatar.png',
    });

    expect(adminDoc.name).toBe('Muhammad Adil');
    expect(adminDoc.phone).toBe('+92 300 1234567');
    expect(adminDoc.avatarUrl).toBe('https://example.com/avatar.png');
    expect(adminDoc.save).toHaveBeenCalledTimes(1);
    expect(updated.avatar).toBe('https://example.com/avatar.png');
    expect(updated.status).toBe('active');
  });

  it('rejects password change if current password is incorrect', async () => {
    const adminDoc = {
      _id: 'admin-1',
      comparePassword: jest.fn().mockResolvedValue(false),
      save: jest.fn(),
    };
    jest.spyOn(User, 'findById').mockReturnValue({ select: jest.fn().mockResolvedValue(adminDoc) });

    await expect(
      AdminService.changePassword('admin-1', {
        currentPassword: 'wrong',
        newPassword: 'newpassword123',
      })
    ).rejects.toMatchObject({ statusCode: 400 });

    expect(adminDoc.save).not.toHaveBeenCalled();
  });

  it('updates admin password when current password matches', async () => {
    const adminDoc = {
      _id: 'admin-1',
      name: 'Admin Baker',
      email: 'admin@bakery.com',
      comparePassword: jest.fn().mockResolvedValue(true),
      save: jest.fn().mockResolvedValue(undefined),
    };
    jest.spyOn(User, 'findById').mockReturnValue({ select: jest.fn().mockResolvedValue(adminDoc) });
    jest.spyOn(AuditLog, 'create').mockResolvedValue({});

    await AdminService.changePassword('admin-1', {
      currentPassword: 'oldpassword',
      newPassword: 'newpassword123',
    });

    expect(adminDoc.password).toBe('newpassword123');
    expect(adminDoc.save).toHaveBeenCalledTimes(1);
  });
});
