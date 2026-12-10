import { apiClient } from './apiClient';

export type ShopOwnerStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export interface ShopOwnerRequest {
  _id: string;
  name: string;
  email: string;
  phone: string;
  createdAt: string;
  shop: {
    name: string;
    address: string;
    description: string;
    logo: string;
    status: ShopOwnerStatus;
    rejectionReason: string;
  };
}

export const shopOwnersApi = {
  getRequests: (status: ShopOwnerStatus | 'all' = 'pending') =>
    apiClient.get<{ success: boolean; requests: ShopOwnerRequest[] }>(
      '/api/v1/admin/shop-owners',
      { status }
    ),

  updateStatus: (
    id: string,
    status: Exclude<ShopOwnerStatus, 'pending'>,
    reason = ''
  ) =>
    apiClient.patch<{ success: boolean; message: string }>(
      `/api/v1/admin/shop-owners/${id}/status`,
      { status, reason }
    ),
};
