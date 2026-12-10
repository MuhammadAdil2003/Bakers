import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { ShopOwnerUser } from '../api/shopOwnerApi';

interface ShopOwnerAuthValue {
  user: ShopOwnerUser | null;
  setUser: (user: ShopOwnerUser) => void;
  clearSession: () => void;
}

const ShopOwnerAuthContext = createContext<ShopOwnerAuthValue | null>(null);

function readUser(): ShopOwnerUser | null {
  try {
    const stored = localStorage.getItem('bakecraft_shop_owner_user');
    return stored ? (JSON.parse(stored) as ShopOwnerUser) : null;
  } catch {
    localStorage.removeItem('bakecraft_shop_owner_user');
    return null;
  }
}

export function ShopOwnerAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<ShopOwnerUser | null>(readUser);
  const setUser = useCallback((nextUser: ShopOwnerUser) => {
    setUserState(nextUser);
    localStorage.setItem('bakecraft_shop_owner_user', JSON.stringify(nextUser));
  }, []);
  const clearSession = useCallback(() => {
    setUserState(null);
    localStorage.removeItem('bakecraft_shop_owner_user');
    localStorage.removeItem('bakecraft_shop_owner_token');
  }, []);

  const value = useMemo<ShopOwnerAuthValue>(
    () => ({ user, setUser, clearSession }),
    [user, setUser, clearSession]
  );

  return <ShopOwnerAuthContext.Provider value={value}>{children}</ShopOwnerAuthContext.Provider>;
}

export function useShopOwnerAuth() {
  const context = useContext(ShopOwnerAuthContext);
  if (!context) throw new Error('useShopOwnerAuth must be used within ShopOwnerAuthProvider');
  return context;
}
