import { jest } from '@jest/globals';
import mongoose from 'mongoose';
import { Order } from '../src/modules/orders/order.model.js';
import { Product } from '../src/modules/products/product.model.js';
import { Review } from '../src/modules/reviews/review.model.js';
import { ReviewService } from '../src/modules/reviews/review.service.js';
import {
  createReviewSchema,
  reviewReplySchema,
} from '../src/modules/reviews/review.validation.js';

describe('Product reviews', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('requires a valid rating and comment for review submissions', () => {
    expect(createReviewSchema.validate({ rating: 5, comment: 'Great cake!' }).error).toBeUndefined();
    expect(createReviewSchema.validate({ rating: 6, comment: 'Great cake!' }).error).toBeDefined();
    expect(createReviewSchema.validate({ rating: 5, comment: 'ok' }).error).toBeDefined();
  });

  it('accepts a bounded shop reply and rejects unrelated fields', () => {
    expect(reviewReplySchema.validate({ reply: 'Thanks for your feedback!' }).error).toBeUndefined();
    expect(reviewReplySchema.validate({ reply: 'Thanks!', shopOwner: 'another-id' }).error).toBeDefined();
  });

  it('only updates replies for the authenticated shop owner', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const reviewId = new mongoose.Types.ObjectId();
    const review = {
      _id: reviewId,
      product: { _id: new mongoose.Types.ObjectId(), title: 'Owner Cake', image: '' },
      customer: { name: 'Customer' },
      rating: 5,
      comment: 'Excellent.',
      reply: 'Thank you!',
      repliedAt: new Date(),
      isVerifiedPurchase: true,
      createdAt: new Date(),
    };
    const query = {
      populate: jest.fn().mockReturnThis(),
      then: (resolve, reject) => Promise.resolve(review).then(resolve, reject),
    };
    const update = jest.spyOn(Review, 'findOneAndUpdate').mockReturnValue(query);

    const result = await ReviewService.replyToReview(ownerId, reviewId.toString(), 'Thank you!');

    expect(update.mock.calls[0][0]).toEqual({ _id: reviewId.toString(), shopOwner: ownerId });
    expect(result.reply).toBe('Thank you!');
  });

  it('requires a delivered purchase before accepting a customer review', async () => {
    const customerId = new mongoose.Types.ObjectId();
    const productId = new mongoose.Types.ObjectId();
    const product = { _id: productId, shopOwner: new mongoose.Types.ObjectId(), isHidden: false };
    const orderQuery = {
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue([{
        status: 'pending',
        items: [{ product: productId, ownerStatus: 'preparing' }],
      }]),
    };
    jest.spyOn(Product, 'findById').mockResolvedValue(product);
    jest.spyOn(Review, 'findOne').mockResolvedValue(null);
    jest.spyOn(Order, 'find').mockReturnValue(orderQuery);
    const create = jest.spyOn(Review, 'create');

    await expect(ReviewService.createProductReview(customerId, productId.toString(), {
      rating: 5,
      comment: 'Great cake!',
    })).rejects.toMatchObject({ statusCode: 403 });
    expect(create).not.toHaveBeenCalled();
  });

  it('creates one verified review and updates the existing product rating', async () => {
    const customerId = new mongoose.Types.ObjectId();
    const ownerId = new mongoose.Types.ObjectId();
    const productId = new mongoose.Types.ObjectId();
    const product = {
      _id: productId,
      shopOwner: ownerId,
      isHidden: false,
      rating: 4,
      reviewsCount: 2,
      save: jest.fn().mockResolvedValue(undefined),
    };
    const review = {
      _id: new mongoose.Types.ObjectId(),
      product: { _id: productId, title: 'Owner Cake', image: '' },
      customer: { name: 'Customer' },
      rating: 5,
      comment: 'Great cake!',
      reply: '',
      isVerifiedPurchase: true,
      createdAt: new Date(),
      populate: jest.fn().mockResolvedValue(undefined),
    };
    const orderQuery = {
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue([{
        status: 'pending',
        items: [{ product: productId, ownerStatus: 'delivered' }],
      }]),
    };
    jest.spyOn(Product, 'findById').mockResolvedValue(product);
    jest.spyOn(Review, 'findOne').mockResolvedValue(null);
    jest.spyOn(Order, 'find').mockReturnValue(orderQuery);
    const create = jest.spyOn(Review, 'create').mockResolvedValue(review);

    const result = await ReviewService.createProductReview(customerId, productId.toString(), {
      rating: 5,
      comment: 'Great cake!',
    });

    expect(create.mock.calls[0][0]).toMatchObject({
      product: productId,
      shopOwner: ownerId,
      customer: customerId,
      isVerifiedPurchase: true,
    });
    expect(product.reviewsCount).toBe(3);
    expect(product.rating).toBe(4.33);
    expect(product.save).toHaveBeenCalledTimes(1);
    expect(result.isVerifiedPurchase).toBe(true);
  });
});
