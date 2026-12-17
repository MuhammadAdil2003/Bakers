import mongoose from 'mongoose';

export const DEAL_DISCOUNT_TYPES = ['percentage', 'fixed', 'free_delivery'];

const dealSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 600,
    },
    eventTag: {
      type: String,
      trim: true,
      default: 'Special Event',
      maxlength: 60,
      index: true,
    },
    promoCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
      maxlength: 40,
    },
    discountType: {
      type: String,
      enum: DEAL_DISCOUNT_TYPES,
      default: 'percentage',
    },
    discountValue: {
      type: Number,
      default: 0,
      min: 0,
    },
    badgeText: {
      type: String,
      trim: true,
      default: '',
      maxlength: 40,
    },
    minOrderAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    category: {
      type: String,
      trim: true,
      default: 'All',
      maxlength: 60,
    },
    image: {
      type: String,
      trim: true,
      default: '',
    },
    shopOwner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    shopName: {
      type: String,
      trim: true,
      default: 'BakeHouse Official',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    createdByRole: {
      type: String,
      enum: ['admin', 'shop_owner'],
      required: true,
      index: true,
    },
    startsAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  { timestamps: true }
);

export const Deal = mongoose.model('Deal', dealSchema);
