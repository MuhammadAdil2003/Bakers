import mongoose from 'mongoose';

export const COMPLAINT_CATEGORIES = [
  'quality',
  'late_delivery',
  'wrong_item',
  'hygiene',
  'behavior',
  'pricing',
  'other',
];

export const COMPLAINT_STATUSES = ['open', 'under_review', 'resolved', 'dismissed'];

export const COMPLAINT_ACTIONS = [
  'none',
  'warning_issued',
  'shop_suspended',
  'shop_reactivated',
  'shop_deleted',
];

const complaintSchema = new mongoose.Schema(
  {
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    customerName: {
      type: String,
      trim: true,
      required: true,
    },
    customerEmail: {
      type: String,
      trim: true,
      required: true,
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
      required: true,
    },
    category: {
      type: String,
      enum: COMPLAINT_CATEGORIES,
      default: 'other',
    },
    subject: {
      type: String,
      trim: true,
      required: true,
      maxlength: 140,
    },
    description: {
      type: String,
      trim: true,
      required: true,
      maxlength: 2000,
    },
    orderReference: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: COMPLAINT_STATUSES,
      default: 'open',
      index: true,
    },
    adminNote: {
      type: String,
      trim: true,
      default: '',
    },
    actionTaken: {
      type: String,
      enum: COMPLAINT_ACTIONS,
      default: 'none',
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

export const Complaint = mongoose.model('Complaint', complaintSchema);
