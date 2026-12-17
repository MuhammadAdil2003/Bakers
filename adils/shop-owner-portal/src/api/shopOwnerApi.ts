export interface ShopOwnerUser {
  _id: string;
  name: string;
  email: string;
  phone: string;
  role: 'shop_owner';
  shop: {
    name: string;
    address: string;
    description: string;
    logo: string;
    status: 'pending' | 'approved' | 'rejected' | 'suspended';
    rejectionReason: string;
    suspensionReason?: string;
  };
}

export interface ShopOwnerWarning {
  _id: string;
  severity: 'notice' | 'warning' | 'final_warning';
  title: string;
  message: string;
  acknowledged: boolean;
  createdAt: string;
}

export type ShopDealDiscountType = 'percentage' | 'fixed' | 'free_delivery';

export interface ShopDeal {
  _id: string;
  title: string;
  description: string;
  eventTag: string;
  promoCode: string;
  discountType: ShopDealDiscountType;
  discountValue: number;
  badgeText: string;
  minOrderAmount: number;
  category: string;
  image?: string;
  expiresAt?: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface UpsertShopDealInput {
  title: string;
  description: string;
  promoCode: string;
  discountType: ShopDealDiscountType;
  discountValue: number;
  minOrderAmount: number;
  category: string;
  image?: string;
  expiresAt?: string | null;
  isActive: boolean;
}

export interface ShopProduct {
  _id: string;
  id: string;
  name: string;
  title: string;
  description: string;
  category: string;
  price: number;
  discount: number;
  stock: number;
  images: string[];
  image: string;
  isAvailable: boolean;
  inStock: boolean;
  isHidden: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ShopOrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'ready_for_pickup'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export interface ShopOwnerOrderItem {
  id: string;
  productId: string;
  title: string;
  quantity: number;
  price: number;
  image: string;
  status: ShopOrderStatus;
  estimatedDeliveryAt?: string | null;
}

export interface ShopOwnerOrder {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  currency: string;
  subtotal: number;
  createdAt: string;
  customer: {
    name: string;
    phone: string;
    email: string;
  };
  shippingAddress: {
    street?: string;
    addressLine?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    zipCode?: string;
    country?: string;
  };
  specialNotes: string;
  items: ShopOwnerOrderItem[];
}

export interface ShopOwnerDashboard {
  stats: {
    totalProducts: number;
    totalOrders: number;
    pendingOrders: number;
    totalSales: number;
    lowStockCount: number;
  };
  salesByDay: Array<{ date: string; label: string; sales: number }>;
  recentOrders: ShopOwnerOrder[];
}

export interface ShopOwnerReport {
  from: string;
  to: string;
  summary: {
    totalSales: number;
    totalItems: number;
    totalOrders: number;
  };
  dailySales: Array<{
    date: string;
    sales: number;
    totalItems: number;
    totalOrders: number;
  }>;
  bestSellers: Array<{
    productId: string;
    title: string;
    quantity: number;
    sales: number;
  }>;
}

export interface ShopOwnerReview {
  id: string;
  product: { id: string; title: string; image: string };
  customer: { name: string };
  rating: number;
  comment: string;
  reply: string;
  repliedAt: string | null;
  isVerifiedPurchase: boolean;
  createdAt: string;
}

interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
}

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  const token = localStorage.getItem('bakecraft_shop_owner_token');
  if (!(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('Accept', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${API_URL}${endpoint}`, { ...options, headers });
  } catch {
    throw new Error(
      `Could not connect to the BakeCraft API at ${API_URL}. Start the backend or set VITE_API_URL to its reachable address.`
    );
  }
  const payload = (await response.json().catch(() => null)) as ApiEnvelope<T> | null;
  if (!response.ok || !payload?.success) {
    throw new Error(payload?.message || `Request failed (${response.status})`);
  }
  return payload.data;
}

export const shopOwnerApi = {
  register: (data: FormData) =>
    request<{ user: ShopOwnerUser; token: string }>('/api/v1/shop-owner/register', {
      method: 'POST',
      body: data,
    }),

  login: (email: string, password: string) =>
    request<{ user: ShopOwnerUser; token: string }>('/api/v1/shop-owner/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  getProfile: () => request<ShopOwnerUser>('/api/v1/shop-owner/me'),
  updateProfile: (data: FormData) =>
    request<ShopOwnerUser>('/api/v1/shop-owner/profile', {
      method: 'PUT',
      body: data,
    }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<null>('/api/v1/shop-owner/settings/password', {
      method: 'PATCH',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  getDashboard: () => request<ShopOwnerDashboard>('/api/v1/shop-owner/dashboard'),
  getReports: (from: string, to: string) =>
    request<ShopOwnerReport>(`/api/v1/shop-owner/reports?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
  getReviews: (page = 1, limit = 20) =>
    request<{ reviews: ShopOwnerReview[]; pagination: { page: number; limit: number; total: number; totalPages: number } }>(
      `/api/v1/shop-owner/reviews?page=${page}&limit=${limit}`
    ),
  replyToReview: (reviewId: string, reply: string) =>
    request<ShopOwnerReview>(`/api/v1/shop-owner/reviews/${reviewId}/reply`, {
      method: 'PATCH',
      body: JSON.stringify({ reply }),
    }),

  getProducts: () => request<ShopProduct[]>('/api/v1/shop-owner/products'),

  createProduct: (data: FormData) =>
    request<ShopProduct>('/api/v1/shop-owner/products', {
      method: 'POST',
      body: data,
    }),

  updateProduct: (id: string, data: FormData) =>
    request<ShopProduct>(`/api/v1/shop-owner/products/${id}`, {
      method: 'PUT',
      body: data,
    }),

  deleteProduct: (id: string) =>
    request<null>(`/api/v1/shop-owner/products/${id}`, { method: 'DELETE' }),

  setProductHidden: (id: string, isHidden: boolean) =>
    request<ShopProduct>(`/api/v1/shop-owner/products/${id}/visibility`, {
      method: 'PATCH',
      body: JSON.stringify({ isHidden }),
    }),

  getOrders: (page = 1, limit = 20) =>
    request<{ orders: ShopOwnerOrder[]; pagination: { page: number; limit: number; total: number; totalPages: number } }>(
      `/api/v1/shop-owner/orders?page=${page}&limit=${limit}`
    ),

  updateOrderItemStatus: (
    orderId: string,
    itemId: string,
    update: { status?: ShopOrderStatus; estimatedDeliveryAt?: string | null },
  ) =>
    request<ShopOwnerOrder>(`/api/v1/shop-owner/orders/${orderId}/items/${itemId}/status`, {
      method: 'PATCH',
      body: JSON.stringify(update),
    }),

  getWarnings: () => request<ShopOwnerWarning[]>('/api/v1/shop-owner/warnings'),

  acknowledgeWarning: (warningId: string) =>
    request<ShopOwnerWarning>(`/api/v1/shop-owner/warnings/${warningId}/acknowledge`, {
      method: 'PATCH',
    }),

  getDeals: () => request<ShopDeal[]>('/api/v1/shop-owner/deals'),

  createDeal: (payload: UpsertShopDealInput | FormData) =>
    request<ShopDeal>('/api/v1/shop-owner/deals', {
      method: 'POST',
      body: payload instanceof FormData ? payload : JSON.stringify(payload),
    }),

  updateDeal: (id: string, payload: UpsertShopDealInput | FormData) =>
    request<ShopDeal>(`/api/v1/shop-owner/deals/${id}`, {
      method: 'PUT',
      body: payload instanceof FormData ? payload : JSON.stringify(payload),
    }),

  toggleDeal: (id: string) =>
    request<ShopDeal>(`/api/v1/shop-owner/deals/${id}/toggle`, {
      method: 'PATCH',
    }),

  deleteDeal: (id: string) =>
    request<null>(`/api/v1/shop-owner/deals/${id}`, { method: 'DELETE' }),
};
