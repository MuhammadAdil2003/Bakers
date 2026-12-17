import { User } from '../users/user.model.js';
import { Product } from '../products/product.model.js';
import { AuditLog } from '../admin/auditLog.model.js';
import { ShopWarning } from '../complaints/shopWarning.model.js';
import { Deal } from '../deals/deal.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { generateToken } from '../../utils/generateToken.js';
import { sanitizeUser } from '../../utils/sanitize.js';
import { ROLES } from '../../utils/constants.js';

export class ShopOwnerService {
  static async register(data, logoPath = '') {
    const existingUser = await User.findOne({ email: data.email });
    if (existingUser) {
      throw new ApiError(400, 'Email is already in use');
    }

    const user = await User.create({
      name: data.name,
      email: data.email,
      password: data.password,
      phone: data.phone,
      role: ROLES.SHOP_OWNER,
      shop: {
        name: data.shopName,
        address: data.address,
        description: data.description,
        logo: logoPath,
        status: 'pending',
        rejectionReason: '',
      },
    });

    return {
      user: sanitizeUser(user),
      token: generateToken(user._id, user.role),
    };
  }

  static async login({ email, password }) {
    const user = await User.findOne({ email, role: ROLES.SHOP_OWNER }).select('+password');
    if (!user || !(await user.comparePassword(password))) {
      throw new ApiError(401, 'Invalid email or password');
    }

    return {
      user: sanitizeUser(user),
      token: generateToken(user._id, user.role),
    };
  }

  static async getProfile(userId) {
    const user = await User.findOne({ _id: userId, role: ROLES.SHOP_OWNER });
    if (!user || !user.shop) {
      throw new ApiError(404, 'Shop owner account not found');
    }
    return sanitizeUser(user);
  }

  static async updateProfile(userId, data, logoPath) {
    const user = await User.findOne({ _id: userId, role: ROLES.SHOP_OWNER });
    if (!user || !user.shop) {
      throw new ApiError(404, 'Shop owner account not found');
    }

    user.name = data.name;
    user.phone = data.phone;
    user.shop.name = data.shopName;
    user.shop.address = data.address;
    user.shop.description = data.description;
    if (logoPath) user.shop.logo = logoPath;

    await user.save();
    return sanitizeUser(user);
  }

  static async changePassword(userId, { currentPassword, newPassword }) {
    const user = await User.findOne({ _id: userId, role: ROLES.SHOP_OWNER }).select('+password');
    if (!user) {
      throw new ApiError(404, 'Shop owner account not found');
    }
    if (!(await user.comparePassword(currentPassword))) {
      throw new ApiError(400, 'Current password is incorrect');
    }

    user.password = newPassword;
    await user.save();
  }

  static async getRequests(status) {
    const filter = { role: ROLES.SHOP_OWNER };
    if (status && status !== 'all') {
      filter['shop.status'] = status;
    }

    const users = await User.find(filter).sort({ createdAt: -1 });
    return users.map(sanitizeUser);
  }

  static async getPublicBakers() {
    const users = await User.find({
      role: ROLES.SHOP_OWNER,
      'shop.status': 'approved',
    })
      .select('name avatarUrl shop createdAt')
      .sort({ createdAt: -1 })
      .lean();

    return users.map((u) => ({
      id: String(u._id),
      ownerName: u.name,
      avatarUrl: u.avatarUrl || '',
      shopName: u.shop?.name || u.name,
      address: u.shop?.address || '',
      description: u.shop?.description || '',
      logo: u.shop?.logo || '',
    }));
  }

  static async updateStatus(userId, { status, reason = '' }, adminUser = null) {
    const updateSet = {
      'shop.status': status,
      'shop.rejectionReason': status === 'rejected' ? reason : '',
    };
    if (status === 'suspended') {
      updateSet['shop.suspensionReason'] = reason;
    } else if (status === 'approved') {
      updateSet['shop.suspensionReason'] = '';
    }

    const user = await User.findOneAndUpdate(
      { _id: userId, role: ROLES.SHOP_OWNER },
      { $set: updateSet },
      { new: true, runValidators: true }
    );

    if (!user) {
      throw new ApiError(404, 'Shop owner request not found');
    }

    if (status === 'suspended' || status === 'rejected') {
      await Product.updateMany({ shopOwner: user._id }, { $set: { isHidden: true } });
    } else if (status === 'approved') {
      await Product.updateMany({ shopOwner: user._id }, { $set: { isHidden: false } });
    }

    if (adminUser) {
      await AuditLog.create({
        adminName: adminUser.name || 'Administrator',
        adminEmail: adminUser.email || 'admin@bakery.com',
        action: `Updated shop "${user.shop?.name || user.name}" status to ${status}`,
        resourceType: 'user',
        resourceId: String(user._id),
        metadata: { status, reason },
      });
    }

    return sanitizeUser(user);
  }

  static async deleteShop(userId, adminUser = null) {
    const user = await User.findOne({ _id: userId, role: ROLES.SHOP_OWNER });
    if (!user) {
      throw new ApiError(404, 'Shop owner not found');
    }

    const shopName = user.shop?.name || user.name;
    await Product.deleteMany({ shopOwner: user._id });
    await ShopWarning.deleteMany({ shopOwner: user._id });
    await Deal.deleteMany({ shopOwner: user._id });
    await User.deleteOne({ _id: user._id });

    if (adminUser) {
      await AuditLog.create({
        adminName: adminUser.name || 'Administrator',
        adminEmail: adminUser.email || 'admin@bakery.com',
        action: `Deleted shop "${shopName}" and its products`,
        resourceType: 'user',
        resourceId: String(userId),
        metadata: { shopName, email: user.email },
      });
    }

    return { id: String(userId), shopName };
  }

  static async issueWarningToShop(userId, { severity, title, message, complaintId = null }, adminUser) {
    const user = await User.findOne({ _id: userId, role: ROLES.SHOP_OWNER });
    if (!user || !user.shop) {
      throw new ApiError(404, 'Shop owner not found');
    }

    const warning = await ShopWarning.create({
      shopOwner: user._id,
      shopName: user.shop.name || user.name,
      complaint: complaintId || null,
      severity,
      title,
      message,
      issuedBy: adminUser._id,
    });

    await AuditLog.create({
      adminName: adminUser.name || 'Administrator',
      adminEmail: adminUser.email || 'admin@bakery.com',
      action: `Issued ${severity} to shop "${user.shop.name}"`,
      resourceType: 'user',
      resourceId: String(user._id),
      metadata: { warningId: String(warning._id), title, severity },
    });

    return warning;
  }

  static async getWarningsForOwner(userId) {
    return ShopWarning.find({ shopOwner: userId })
      .select('-complaint')
      .sort({ createdAt: -1 })
      .lean();
  }

  static async acknowledgeWarning(userId, warningId) {
    const warning = await ShopWarning.findOneAndUpdate(
      { _id: warningId, shopOwner: userId },
      { $set: { acknowledged: true, acknowledgedAt: new Date() } },
      { new: true }
    ).select('-complaint');
    if (!warning) {
      throw new ApiError(404, 'Warning not found');
    }
    return warning;
  }
}
