import mongoose from 'mongoose';
import { ApiError } from '../../utils/ApiError.js';
import { Order } from '../orders/order.model.js';
import { Product } from '../products/product.model.js';
import { Review } from './review.model.js';

function idString(value) {
  return value ? value.toString() : '';
}

function ownerReviewItemStatus(item, orderStatus) {
  if (item.ownerStatus) return item.ownerStatus;
  return orderStatus === 'completed' ? 'delivered' : orderStatus;
}

function mapReview(review) {
  const product = review.product &&
    typeof review.product === 'object' &&
    (review.product.title || review.product.name)
    ? review.product
    : null;
  const customer = review.customer &&
    typeof review.customer === 'object' &&
    review.customer.name
    ? review.customer
    : null;

  return {
    id: idString(review._id),
    product: product
      ? {
          id: idString(product._id),
          title: product.title || product.name || '',
          image: product.image || product.images?.[0] || '',
        }
        : { id: idString(review.product?._id || review.product), title: '', image: '' },
    customer: { name: customer?.name || 'Customer' },
    rating: review.rating,
    comment: review.comment,
    reply: review.reply || '',
    repliedAt: review.repliedAt || null,
    isVerifiedPurchase: review.isVerifiedPurchase,
    createdAt: review.createdAt,
  };
}

export class ReviewService {
  static async getProductReviews(productId, { page = 1, limit = 20 } = {}) {
    if (!mongoose.isValidObjectId(productId)) {
      throw new ApiError(404, 'Product not found');
    }

    const product = await Product.findById(productId).select('shopOwner isHidden');
    if (!product || (product.shopOwner && product.isHidden)) {
      throw new ApiError(404, 'Product not found');
    }

    const skip = (page - 1) * limit;
    const [reviews, total] = await Promise.all([
      Review.find({ product: productId })
        .populate('customer', 'name')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Review.countDocuments({ product: productId }),
    ]);

    return {
      reviews: reviews.map(mapReview),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  static async createProductReview(customerId, productId, { rating, comment }) {
    if (!mongoose.isValidObjectId(productId)) {
      throw new ApiError(404, 'Product not found');
    }

    const product = await Product.findById(productId);
    if (!product || (product.shopOwner && product.isHidden)) {
      throw new ApiError(404, 'Product not found');
    }

    const existingReview = await Review.findOne({ product: productId, customer: customerId });
    if (existingReview) {
      throw new ApiError(409, 'You have already reviewed this product');
    }

    const orders = await Order.find({
      user: customerId,
      'items.product': productId,
    })
      .select('status items.product items.ownerStatus')
      .lean();
    const deliveredPurchase = orders.some((order) =>
      order.items.some((item) =>
        idString(item.product) === idString(productId) &&
        ownerReviewItemStatus(item, order.status) === 'delivered'
      )
    );
    if (!deliveredPurchase) {
      throw new ApiError(403, 'You can review a product after its delivery');
    }

    let review;
    try {
      review = await Review.create({
        product: product._id,
        shopOwner: product.shopOwner || null,
        customer: customerId,
        rating,
        comment,
        isVerifiedPurchase: true,
      });
    } catch (error) {
      if (error?.code === 11000) {
        throw new ApiError(409, 'You have already reviewed this product');
      }
      throw error;
    }

    const oldCount = Math.max(0, product.reviewsCount || 0);
    const newCount = oldCount + 1;
    product.rating = Number((((product.rating || 0) * oldCount + rating) / newCount).toFixed(2));
    product.reviewsCount = newCount;
    await product.save();

    await review.populate('customer', 'name');
    await review.populate('product', 'name title image images');
    return mapReview(review);
  }

  static async getShopOwnerReviews(ownerId, { page = 1, limit = 20 } = {}) {
    const filter = { shopOwner: ownerId };
    const skip = (page - 1) * limit;
    const [reviews, total] = await Promise.all([
      Review.find(filter)
        .populate('product', 'name title image images')
        .populate('customer', 'name')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Review.countDocuments(filter),
    ]);

    return {
      reviews: reviews.map(mapReview),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  static async replyToReview(ownerId, reviewId, reply) {
    if (!mongoose.isValidObjectId(reviewId)) {
      throw new ApiError(404, 'Review not found');
    }

    const review = await Review.findOneAndUpdate(
      { _id: reviewId, shopOwner: ownerId },
      { $set: { reply, repliedAt: new Date() } },
      { new: true, runValidators: true }
    )
      .populate('product', 'name title image images')
      .populate('customer', 'name');

    if (!review) throw new ApiError(404, 'Review not found');
    return mapReview(review);
  }
}
