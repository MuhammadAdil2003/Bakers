import { ApiError } from '../../utils/ApiError.js';
import { ROLES } from '../../utils/constants.js';

export const requireShopOwner = (req, res, next) => {
  if (!req.user || req.user.role !== ROLES.SHOP_OWNER || !req.user.shop) {
    return next(new ApiError(403, 'Shop owner access is required'));
  }
  next();
};

export const requireApprovedShopOwner = (req, res, next) => {
  if (req.user?.shop?.status !== 'approved') {
    return next(new ApiError(403, 'Your shop must be approved to access this resource'));
  }
  next();
};
