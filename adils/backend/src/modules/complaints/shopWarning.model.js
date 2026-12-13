import mongoose from 'mongoose';

export const WARNING_SEVERITIES = ['notice', 'warning', 'final_warning'];

const shopWarningSchema = new mongoose.Schema(
  {
    shopOwner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    shopName: {
      type: String,
      trim: true,
      required: true,
    },
    complaint: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Complaint',
      default: null,
    },
    severity: {
      type: String,
      enum: WARNING_SEVERITIES,
      default: 'warning',
    },
    title: {
      type: String,
      trim: true,
      required: true,
      maxlength: 140,
    },
    message: {
      type: String,
      trim: true,
      required: true,
      maxlength: 1000,
    },
    issuedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    acknowledged: {
      type: Boolean,
      default: false,
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

export const ShopWarning = mongoose.model('ShopWarning', shopWarningSchema);
