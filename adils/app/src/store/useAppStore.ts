import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { apiClient } from '@/services/apiClient';

interface UserProfile {
  name: string;
  email: string;
  avatarUrl?: string;
}

interface AppState {
  theme: 'light' | 'dark' | 'system';
  user: UserProfile | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  cartCount: number;
  cartItems: any[];
  toastMessage: string | null;
  savedItems: string[]; // wishlist product titles
  
  // Actions
  setTheme: (theme: 'light' | 'dark' | 'system') => void;
  setUser: (user: UserProfile | null) => void;
  setToken: (token: string | null) => void;
  setAuthenticated: (status: boolean) => void;
  setLoading: (status: boolean) => void;
  logout: () => void;
  addToCart: (product: any, qty?: number) => Promise<void>;
  setToastMessage: (msg: string | null) => void;
  clearCart: () => void;
  setCartCount: (count: number) => void;
  fetchBackendCart: () => Promise<void>;
  toggleSaveItem: (title: string) => void;
  updateCartQty: (id: string, delta: number) => void;
  removeFromCart: (id: string) => void;
}

const customStorage = {
  getItem: (name: string) => {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(name);
    }
    return null;
  },
  setItem: (name: string, value: string) => {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(name, value);
    }
  },
  removeItem: (name: string) => {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(name);
    }
  },
};

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      theme: 'system',
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: false,
      cartCount: 0, // Dynamic item count
      cartItems: [],
      toastMessage: null,
      savedItems: [], // Dynamic wishlist

      setTheme: (theme) => set({ theme }),
      setUser: (user) => set({ user, isAuthenticated: !!user }),
      setToken: (token) => set({ token }),
      setAuthenticated: (isAuthenticated) => set({ isAuthenticated }),
      setLoading: (isLoading) => set({ isLoading }),
      logout: () => set({ user: null, token: null, isAuthenticated: false, cartItems: [], cartCount: 0 }),
  addToCart: async (product, qty = 1) => {
        const rawId = product?.id || product?._id;
        const title = product?.title || product?.name || 'Custom Bake';
        const productId = rawId || `local:${title}`;
        const price = Number(product?.price) || 0;

        set((state) => {
          const existing = state.cartItems.find(i => i.id === productId);
          const newItems = existing
            ? state.cartItems.map(i => i.id === productId ? { ...i, qty: i.qty + qty } : i)
            : [...state.cartItems, {
                id: productId,
                title,
                price,
                qty,
                image: product?.image || '',
                baker: product?.bakerName || product?.baker?.name || product?.baker || 'Baker',
              }];

          return {
            cartItems: newItems,
            cartCount: state.cartCount + qty,
            toastMessage: qty > 1 ? `Added ${qty} items to cart! 🍰` : 'Added item to cart! 🍰',
          };
        });

        if (/^[0-9a-fA-F]{24}$/.test(productId)) {
          try {
            await apiClient.post('/cart', { productId, quantity: qty });
          } catch (err) {
            console.warn('Failed to sync item to remote cart', err);
          }
        }
  },
  updateCartQty: async (id, delta) => {
    try {
      const currentState = get();
      const existing = currentState.cartItems.find(i => i.id === id);
      if (!existing) return;
      const newQty = Math.max(0, existing.qty + delta);
      
      if (newQty === 0) {
        await apiClient.delete(`/cart/${id}`);
      } else {
        await apiClient.put(`/cart/${id}`, { quantity: newQty });
      }

      set((state) => {
        let diff = 0;
        const newItems = state.cartItems.map(item => {
          if (item.id === id) {
            diff = newQty - item.qty;
            return { ...item, qty: newQty };
          }
          return item;
        }).filter(item => item.qty > 0);

        return {
          cartItems: newItems,
          cartCount: Math.max(0, state.cartCount + diff)
        };
      });
    } catch (err) {
      console.warn('Failed to update remote cart', err);
    }
  },
  removeFromCart: async (id) => {
    try {
      await apiClient.delete(`/cart/${id}`);
      set((state) => {
        const item = state.cartItems.find(i => i.id === id);
        const itemQty = item ? item.qty : 0;
        return {
          cartItems: state.cartItems.filter(i => i.id !== id),
          cartCount: Math.max(0, state.cartCount - itemQty)
        };
      });
    } catch (err) {
      console.warn('Failed to remove from remote cart', err);
    }
  },
  setToastMessage: (toastMessage) => set({ toastMessage }),
  clearCart: async () => {
    try {
      await apiClient.delete('/cart');
      set({ cartCount: 0, cartItems: [] });
    } catch (err) {
      console.warn('Failed to clear remote cart', err);
      set({ cartCount: 0, cartItems: [] });
    }
  },
  setCartCount: (cartCount) => set({ cartCount }),
  fetchBackendCart: async () => {
    try {
      const res = await apiClient.get('/cart');
      const cart = res.data?.data;
      if (cart && cart.items) {
        const mappedItems = cart.items.map((ci: any) => ({
          id: ci.product?._id,
          title: ci.product?.name || ci.product?.title,
          price: ci.product?.price || 0,
          qty: ci.quantity,
          image: ci.product?.image,
          baker: ci.product?.baker?.name || 'Baker'
        })).filter((i: any) => i.id);

        const localItems = get().cartItems.filter(
          (item) => !/^[0-9a-fA-F]{24}$/.test(item.id)
        );
        const mergedItems = [...mappedItems, ...localItems];
        const totalCount = mergedItems.reduce((acc: number, cur: any) => acc + cur.qty, 0);

        set({ cartItems: mergedItems, cartCount: totalCount });
      }
    } catch (err) {
      console.warn('Failed to fetch remote cart', err);
    }
  },
  toggleSaveItem: (title) => set((state) => {
    const exists = state.savedItems.includes(title);
    const updated = exists 
      ? state.savedItems.filter(item => item !== title)
      : [...state.savedItems, title];
    
    return {
      savedItems: updated,
      toastMessage: exists ? 'Removed from Wishlist 💔' : 'Added to Wishlist! 💖'
    };
  }),
}),
    {
      name: 'bakecraft_user_store',
      storage: createJSONStorage(() => customStorage),
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
        savedItems: state.savedItems,
      }),
    }
  )
);
