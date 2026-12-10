import { User } from '../users/user.model.js';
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

  static async updateStatus(userId, { status, reason = '' }) {
    const user = await User.findOneAndUpdate(
      { _id: userId, role: ROLES.SHOP_OWNER },
      {
        $set: {
          'shop.status': status,
          'shop.rejectionReason': status === 'rejected' ? reason : '',
        },
      },
      { new: true, runValidators: true }
    );

    if (!user) {
      throw new ApiError(404, 'Shop owner request not found');
    }
    return sanitizeUser(user);
  }
}
