import { apiClient } from './apiClient';

export type DealDiscountType = 'percentage' | 'fixed' | 'free_delivery';

export interface SpecialDeal {
  _id: string;
  title: string;
  description: string;
  eventTag: string;
  promoCode: string;
  discountType: DealDiscountType;
  discountValue: number;
  badgeText: string;
  minOrderAmount: number;
  category: string;
  image?: string;
  shopOwner?: {
    _id: string;
    name: string;
    email: string;
    shop?: { name: string; status: string };
  } | null;
  shopName: string;
  createdByRole: 'admin' | 'shop_owner';
  startsAt?: string | null;
  expiresAt?: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface UpsertDealInput {
  title: string;
  description: string;
  promoCode: string;
  discountType: DealDiscountType;
  discountValue: number;
  badgeText?: string;
  minOrderAmount: number;
  category: string;
  image?: string;
  expiresAt?: string | null;
  isActive: boolean;
}

export const dealsApi = {
  getAll: (source: 'all' | 'admin' | 'shop_owner' = 'all') =>
    apiClient.get<{ success: boolean; data: SpecialDeal[] }>(
      '/api/v1/admin/deals',
      { source }
    ),

  create: (payload: UpsertDealInput | FormData) =>
    apiClient.post<{ success: boolean; data: SpecialDeal }>(
      '/api/v1/admin/deals',
      payload
    ),

  update: (id: string, payload: UpsertDealInput | FormData) =>
    apiClient.put<{ success: boolean; data: SpecialDeal }>(
      `/api/v1/admin/deals/${id}`,
      payload
    ),

  toggle: (id: string) =>
    apiClient.patch<{ success: boolean; data: SpecialDeal }>(
      `/api/v1/admin/deals/${id}/toggle`
    ),

  remove: (id: string) =>
    apiClient.delete<{ success: boolean }>(`/api/v1/admin/deals/${id}`),
};
