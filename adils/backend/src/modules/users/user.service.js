import { User } from './user.model.js';
import { Cart } from '../cart/cart.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { getPagination, getPagingData } from '../../utils/pagination.js';
import { UploadService } from '../uploads/upload.service.js';
import { encryptCnic, getCnicLast4 } from '../../utils/cnic-encryption.js';

export class UserService {
  static async getUserProfile(userId) {
    const user = await User.findById(userId).populate('wishlist');
    if (!user) {
      throw new ApiError(404, 'User not found');
    }
    return user;
  }

  static async updateUserProfile(userId, updateData) {
    const user = await User.findByIdAndUpdate(userId, updateData, {
      new: true,
      runValidators: true,
    }).populate('wishlist');

    if (!user) {
      throw new ApiError(404, 'User not found');
    }
    return user;
  }

  static async updateAvatar(userId, file) {
    const user = await User.findById(userId);
    if (!user) {
      throw new ApiError(404, 'User not found');
    }

    const uploadedFile = await UploadService.uploadFile(file);
    user.avatarUrl = uploadedFile.url;
    await user.save();
    return user;
  }

  static async changePassword(userId, { currentPassword, newPassword }) {
    const user = await User.findById(userId).select('+password');
    if (!user) {
      throw new ApiError(404, 'User not found');
    }
    if (!(await user.comparePassword(currentPassword))) {
      throw new ApiError(400, 'Current password is incorrect');
    }

    user.password = newPassword;
    await user.save();
  }

  static async deleteAccount(userId, { password }) {
    const user = await User.findById(userId).select('+password');
    if (!user) {
      throw new ApiError(404, 'User not found');
    }
    if (!(await user.comparePassword(password))) {
      throw new ApiError(400, 'Current password is incorrect');
    }

    await Cart.deleteOne({ user: user._id });
    await User.findByIdAndDelete(user._id);
  }

  static async getPaymentDetails(userId) {
    const user = await User.findById(userId).select('+cnicEncrypted');
    if (!user) {
      throw new ApiError(404, 'User not found');
    }

    return {
      phone: user.phone || '',
      cnicLast4: getCnicLast4(user.cnicEncrypted),
    };
  }

  static async updatePaymentDetails(userId, { phone, cnic }) {
    const user = await User.findById(userId).select('+cnicEncrypted');
    if (!user) {
      throw new ApiError(404, 'User not found');
    }

    user.phone = phone;
    if (cnic) {
      user.cnicEncrypted = encryptCnic(cnic.replace(/\D/g, ''));
    }
    await user.save();

    return {
      phone: user.phone,
      cnicLast4: getCnicLast4(user.cnicEncrypted),
    };
  }

  static async getWishlist(userId) {
    const user = await User.findById(userId).populate('wishlist');
    if (!user) {
      throw new ApiError(404, 'User not found');
    }
    return user.wishlist;
  }

  static async toggleWishlist(userId, productId) {
    const user = await User.findById(userId);
    if (!user) {
      throw new ApiError(404, 'User not found');
    }

    const index = user.wishlist.indexOf(productId);
    if (index > -1) {
      user.wishlist.splice(index, 1);
    } else {
      user.wishlist.push(productId);
    }

    await user.save();
    return user.wishlist;
  }

  static async getAllUsers(queryParams = {}) {
    const { page, limit, skip, sort } = getPagination(queryParams);
    const filter = {};
    if (queryParams.search) {
      filter.$or = [
        { name: { $regex: queryParams.search, $options: 'i' } },
        { email: { $regex: queryParams.search, $options: 'i' } },
      ];
    }
    if (queryParams.role) {
      filter.role = queryParams.role;
    }
    const users = await User.find(filter).sort(sort).skip(skip).limit(limit);
    const totalItems = await User.countDocuments(filter);
    const paging = getPagingData(users, page, limit, totalItems);
    return {
      users: paging.items || users,
      pagination: {
        total: paging.totalItems,
        page: paging.currentPage,
        limit: limit,
        totalPages: paging.totalPages,
      },
    };
  }

  static async getUserById(userId) {
    const user = await User.findById(userId).populate('wishlist');
    if (!user) {
      throw new ApiError(404, 'User not found');
    }
    return user;
  }

  static async updateUserStatus(userId, status) {
    const user = await User.findByIdAndUpdate(
      userId,
      { status },
      { new: true, runValidators: true }
    );
    if (!user) {
      throw new ApiError(404, 'User not found');
    }
    return user;
  }
}
