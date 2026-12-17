import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { ReactNode } from 'react';
import { ShopOwnerAuthProvider, useShopOwnerAuth } from './context/ShopOwnerAuthContext';
import { DashboardPage } from './pages/DashboardPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { LoginPage } from './pages/LoginPage';
import { ProductsPage } from './pages/ProductsPage';
import { OrdersPage } from './pages/OrdersPage';
import { RegisterPage } from './pages/RegisterPage';
import { WaitingPage } from './pages/WaitingPage';
import { ReportsPage } from './pages/ReportsPage';
import { ShopProfilePage } from './pages/ShopProfilePage';
import { SettingsPage } from './pages/SettingsPage';
import { ReviewsPage } from './pages/ReviewsPage';
import { DealsPage } from './pages/DealsPage';

function ProtectedOwnerPage({ children }: { children: ReactNode }) {
  const { user } = useShopOwnerAuth();
  if (!localStorage.getItem('bakecraft_shop_owner_token') || !user) return <Navigate to="/login" replace />;
  if (user.shop.status !== 'approved') return <Navigate to="/waiting" replace />;
  return children;
}

function PortalRoutes() {
  const { user } = useShopOwnerAuth();
  const signedIn = Boolean(localStorage.getItem('bakecraft_shop_owner_token') && user);

  return (
    <Routes>
      <Route path="/login" element={signedIn ? <Navigate to={user?.shop.status === 'approved' ? '/dashboard' : '/waiting'} replace /> : <LoginPage />} />
      <Route path="/register" element={signedIn ? <Navigate to="/waiting" replace /> : <RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/waiting" element={<WaitingPage />} />
      <Route path="/dashboard" element={<ProtectedOwnerPage><DashboardPage /></ProtectedOwnerPage>} />
      <Route path="/products" element={<ProtectedOwnerPage><ProductsPage /></ProtectedOwnerPage>} />
      <Route path="/orders" element={<ProtectedOwnerPage><OrdersPage /></ProtectedOwnerPage>} />
      <Route path="/reports" element={<ProtectedOwnerPage><ReportsPage /></ProtectedOwnerPage>} />
      <Route path="/reviews" element={<ProtectedOwnerPage><ReviewsPage /></ProtectedOwnerPage>} />
      <Route path="/deals" element={<ProtectedOwnerPage><DealsPage /></ProtectedOwnerPage>} />
      <Route path="/profile" element={<ProtectedOwnerPage><ShopProfilePage /></ProtectedOwnerPage>} />
      <Route path="/settings" element={<ProtectedOwnerPage><SettingsPage /></ProtectedOwnerPage>} />
      <Route path="*" element={<Navigate to={signedIn ? (user?.shop.status === 'approved' ? '/dashboard' : '/waiting') : '/login'} replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ShopOwnerAuthProvider>
      <BrowserRouter>
        <PortalRoutes />
      </BrowserRouter>
    </ShopOwnerAuthProvider>
  );
}
