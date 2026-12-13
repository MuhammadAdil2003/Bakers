import { apiClient } from './apiClient';
import type { ShopOwnerStatus } from './shopOwnersApi';

export type ComplaintStatus = 'open' | 'under_review' | 'resolved' | 'dismissed';
export type ComplaintCategory =
  | 'quality'
  | 'late_delivery'
  | 'wrong_item'
  | 'hygiene'
  | 'behavior'
  | 'pricing'
  | 'other';
export type WarningSeverity = 'notice' | 'warning' | 'final_warning';

export interface AdminComplaint {
  _id: string;
  customerName: string;
  customerEmail: string;
  shopName: string;
  shopOwner?: {
    _id: string;
    name: string;
    email: string;
    phone?: string;
    shop?: {
      name: string;
      status: ShopOwnerStatus;
      address?: string;
    };
  } | null;
  category: ComplaintCategory;
  subject: string;
  description: string;
  orderReference?: string;
  status: ComplaintStatus;
  adminNote?: string;
  actionTaken?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ComplaintCounts {
  all: number;
  open: number;
  under_review: number;
  resolved: number;
  dismissed: number;
}

export const complaintsApi = {
  getAll: (status: ComplaintStatus | 'all' = 'all') =>
    apiClient.get<{
      success: boolean;
      data: { complaints: AdminComplaint[]; counts: ComplaintCounts };
      complaints: AdminComplaint[];
      counts: ComplaintCounts;
    }>('/api/v1/admin/complaints', { status }),

  updateStatus: (id: string, status: ComplaintStatus, adminNote = '') =>
    apiClient.patch<{ success: boolean; data: AdminComplaint }>(
      `/api/v1/admin/complaints/${id}/status`,
      { status, adminNote }
    ),

  issueWarning: (
    id: string,
    payload: {
      severity: WarningSeverity;
      title: string;
      message: string;
      resolveComplaint?: boolean;
    }
  ) =>
    apiClient.post<{ success: boolean; data: { complaint: AdminComplaint } }>(
      `/api/v1/admin/complaints/${id}/warn`,
      payload
    ),

  takeShopAction: (
    id: string,
    action: 'suspend' | 'reactivate' | 'delete',
    reason = ''
  ) =>
    apiClient.post<{ success: boolean; data: AdminComplaint }>(
      `/api/v1/admin/complaints/${id}/shop-action`,
      { action, reason }
    ),
};
