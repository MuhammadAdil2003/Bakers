/**
 * Read-only queries over the signed-in user's own records.
 * userId always comes from the authenticated request (req.user), never from the message,
 * and is applied to every query, whatever the user's role. Addresses, phone numbers,
 * payment intent ids and admin notes are never selected.
 */
import mongoose from 'mongoose';
import { Order } from '../../orders/order.model.js';
import { Customization } from '../../customizations/customization.model.js';
import { Enrollment } from '../../courses/enrollment.model.js';

function requireUser(userId) {
  if (!userId || !mongoose.Types.ObjectId.isValid(String(userId))) {
    throw new Error('Authenticated user required');
  }
  return userId;
}

export const shortId = (id) => String(id).slice(-6).toUpperCase();

export async function myOrders(userId, { limit = 5 } = {}) {
  const orders = await Order.find({ user: requireUser(userId) })
    .select('status paymentStatus grandTotal totalAmount currency items.title items.quantity items.qty createdAt')
    .sort({ createdAt: -1 })
    .limit(Math.min(10, Math.max(1, limit)))
    .lean();
  return orders.map((o) => ({
    order_ref: shortId(o._id),
    placed_at: o.createdAt,
    status: o.status,
    payment_status: o.paymentStatus,
    total: o.grandTotal ?? o.totalAmount ?? null,
    currency: o.currency || 'PKR',
    items: (o.items || []).map((i) => ({ title: i.title, quantity: i.quantity ?? i.qty ?? 1 })),
  }));
}

export async function myCustomRequests(userId, { limit = 5 } = {}) {
  const requests = await Customization.find({ user: requireUser(userId) })
    .select('flavor size tiers eventDate status quotedPrice createdAt')
    .sort({ createdAt: -1 })
    .limit(Math.min(10, Math.max(1, limit)))
    .lean();
  return requests.map((r) => ({
    request_ref: shortId(r._id),
    flavor: r.flavor,
    size: r.size || null,
    tiers: r.tiers ?? null,
    event_date: r.eventDate || null,
    status: r.status,
    quoted_price: r.quotedPrice ?? null,
  }));
}

export async function myEnrollments(userId, { limit = 10 } = {}) {
  const enrollments = await Enrollment.find({ user: requireUser(userId) })
    .select('course progressPercentage isCompleted paymentStatus createdAt')
    .populate({ path: 'course', select: 'title' })
    .sort({ createdAt: -1 })
    .limit(Math.min(20, Math.max(1, limit)))
    .lean();
  return enrollments.map((e) => ({
    course: e.course?.title || 'Course',
    progress: e.progressPercentage ?? 0,
    completed: Boolean(e.isCompleted),
    payment_status: e.paymentStatus,
  }));
}
