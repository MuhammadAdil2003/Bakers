import { Complaint } from './complaint.model.js';
import { User } from '../users/user.model.js';
import { AuditLog } from '../admin/auditLog.model.js';
import { ShopOwnerService } from '../shop-owner/shop-owner.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { ROLES } from '../../utils/constants.js';

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export class ComplaintService {
  static async createComplaint(customerUser, data) {
    let resolvedShopOwner = null;
    let resolvedShopName = data.shopName;

    if (data.shopOwnerId) {
      const owner = await User.findOne({ _id: data.shopOwnerId, role: ROLES.SHOP_OWNER })
        .select('_id name shop.name')
        .lean();
      if (owner) {
        resolvedShopOwner = owner._id;
        resolvedShopName = owner.shop?.name || data.shopName;
      }
    } else if (data.shopName) {
      const owner = await User.findOne({
        role: ROLES.SHOP_OWNER,
        'shop.name': new RegExp(`^${escapeRegex(data.shopName)}$`, 'i'),
      })
        .select('_id name shop.name')
        .lean();
      if (owner) {
        resolvedShopOwner = owner._id;
        resolvedShopName = owner.shop?.name || data.shopName;
      }
    }

    return Complaint.create({
      customer: customerUser._id,
      customerName: customerUser.name || 'Customer',
      customerEmail: customerUser.email || '',
      shopOwner: resolvedShopOwner,
      shopName: resolvedShopName,
      category: data.category,
      subject: data.subject,
      description: data.description,
      orderReference: data.orderReference || '',
    });
  }

  static async getMyComplaints(customerId) {
    return Complaint.find({ customer: customerId })
      .select('shopName category subject description orderReference status actionTaken adminNote createdAt updatedAt')
      .sort({ createdAt: -1 })
      .lean();
  }

  static async getAdminComplaints(statusFilter = 'all') {
    const filter = {};
    if (statusFilter && statusFilter !== 'all') {
      filter.status = statusFilter;
    }

    const [complaints, openCount, reviewCount, resolvedCount, dismissedCount] = await Promise.all([
      Complaint.find(filter)
        .populate('shopOwner', 'name email phone shop')
        .sort({ createdAt: -1 })
        .lean(),
      Complaint.countDocuments({ status: 'open' }),
      Complaint.countDocuments({ status: 'under_review' }),
      Complaint.countDocuments({ status: 'resolved' }),
      Complaint.countDocuments({ status: 'dismissed' }),
    ]);

    return {
      complaints,
      counts: {
        all: openCount + reviewCount + resolvedCount + dismissedCount,
        open: openCount,
        under_review: reviewCount,
        resolved: resolvedCount,
        dismissed: dismissedCount,
      },
    };
  }

  static async updateStatus(complaintId, { status, adminNote = '' }, adminUser) {
    const complaint = await Complaint.findByIdAndUpdate(
      complaintId,
      {
        $set: {
          status,
          adminNote,
          reviewedBy: adminUser._id,
          reviewedAt: new Date(),
        },
      },
      { new: true, runValidators: true }
    ).populate('shopOwner', 'name email phone shop');

    if (!complaint) {
      throw new ApiError(404, 'Complaint not found');
    }

    await AuditLog.create({
      adminName: adminUser.name || 'Administrator',
      adminEmail: adminUser.email || 'admin@bakery.com',
      action: `Updated complaint on "${complaint.shopName}" to ${status}`,
      resourceType: 'user',
      resourceId: String(complaint._id),
      metadata: { status, adminNote },
    });

    return complaint;
  }

  static async issueWarning(complaintId, { severity, title, message, resolveComplaint = false }, adminUser) {
    const complaint = await Complaint.findById(complaintId);
    if (!complaint) {
      throw new ApiError(404, 'Complaint not found');
    }
    if (!complaint.shopOwner) {
      throw new ApiError(400, 'This complaint is not linked to a registered shop owner account');
    }

    const warning = await ShopOwnerService.issueWarningToShop(
      complaint.shopOwner,
      { severity, title, message, complaintId: complaint._id },
      adminUser
    );

    complaint.actionTaken = 'warning_issued';
    complaint.status = resolveComplaint ? 'resolved' : 'under_review';
    complaint.adminNote = message;
    complaint.reviewedBy = adminUser._id;
    complaint.reviewedAt = new Date();
    await complaint.save();

    const populated = await Complaint.findById(complaint._id)
      .populate('shopOwner', 'name email phone shop')
      .lean();

    return { complaint: populated, warning };
  }

  static async takeShopAction(complaintId, { action, reason = '' }, adminUser) {
    const complaint = await Complaint.findById(complaintId);
    if (!complaint) {
      throw new ApiError(404, 'Complaint not found');
    }
    if (!complaint.shopOwner) {
      throw new ApiError(400, 'This complaint is not linked to a registered shop owner account');
    }

    if (action === 'suspend') {
      await ShopOwnerService.updateStatus(
        complaint.shopOwner,
        { status: 'suspended', reason },
        adminUser
      );
      complaint.actionTaken = 'shop_suspended';
      complaint.status = 'resolved';
      if (reason) complaint.adminNote = reason;
    } else if (action === 'reactivate') {
      await ShopOwnerService.updateStatus(
        complaint.shopOwner,
        { status: 'approved', reason },
        adminUser
      );
      complaint.actionTaken = 'shop_reactivated';
      complaint.status = 'resolved';
      if (reason) complaint.adminNote = reason;
    } else if (action === 'delete') {
      const targetShopOwnerId = complaint.shopOwner;
      await ShopOwnerService.deleteShop(targetShopOwnerId, adminUser);
      complaint.shopOwner = null;
      complaint.actionTaken = 'shop_deleted';
      complaint.status = 'resolved';
      complaint.adminNote = reason || 'Shop deleted by Main Admin';
    }

    complaint.reviewedBy = adminUser._id;
    complaint.reviewedAt = new Date();
    await complaint.save();

    return Complaint.findById(complaint._id)
      .populate('shopOwner', 'name email phone shop')
      .lean();
  }
}
