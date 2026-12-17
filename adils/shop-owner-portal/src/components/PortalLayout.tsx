import {
  BarChart3,
  ClipboardList,
  LogOut,
  Package,
  Settings,
  ShoppingBag,
  Store,
  Tag,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useShopOwnerAuth } from '../context/ShopOwnerAuthContext';
import { Brand } from './Brand';

export function PortalLayout({ children }: { children: ReactNode }) {
  const { user, clearSession } = useShopOwnerAuth();
  const { pathname } = useLocation();

  return (
    <div className="min-h-screen bg-gradient-to-br from-stone-50 via-amber-50/20 to-orange-50/30 text-stone-900 md:flex">
      <aside className="flex shrink-0 flex-col border-b border-stone-200 bg-gradient-to-b from-white via-amber-50/20 to-white p-3 md:sticky md:top-0 md:h-screen md:w-60 md:border-b-0 md:border-r">
        <div className="flex h-14 items-center border-b border-stone-200 px-2">
          <Brand />
        </div>
        <nav className="flex-1 space-y-6 overflow-y-auto py-5 text-xs">
          <section>
            <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-wider text-stone-500">Overview</p>
            <NavItem icon={Store} label="Dashboard" to="/dashboard" active={pathname === '/dashboard'} />
          </section>
          <section>
            <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-wider text-stone-500">Management</p>
            <NavItem icon={Package} label="Products" to="/products" active={pathname === '/products'} />
            <NavItem icon={Tag} label="Special Deals" to="/deals" active={pathname === '/deals'} />
            <NavItem icon={ShoppingBag} label="Orders" to="/orders" active={pathname === '/orders'} />
            <NavItem icon={BarChart3} label="Reports" to="/reports" active={pathname === '/reports'} />
            <NavItem icon={ClipboardList} label="Reviews" to="/reviews" active={pathname === '/reviews'} />
          </section>
          <section>
            <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-wider text-stone-500">Shop</p>
            <NavItem icon={UserRound} label="Shop profile" to="/profile" active={pathname === '/profile'} />
            <NavItem icon={Settings} label="Settings" to="/settings" active={pathname === '/settings'} />
          </section>
        </nav>
        <div className="border-t border-stone-200 px-2 pt-4">
          <p className="truncate text-xs font-semibold text-stone-800">{user?.shop.name}</p>
          <p className="mt-1 truncate text-[11px] text-stone-500">{user?.email}</p>
          <button
            type="button"
            onClick={clearSession}
            className="mt-3 inline-flex items-center gap-2 rounded-lg px-2 py-2 text-xs font-medium text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-stone-200 bg-white/85 px-4 backdrop-blur sm:px-6">
          <div>
            <p className="text-xs font-semibold text-stone-800">{user?.shop.name}</p>
            <p className="text-[10px] text-stone-500">Shop Owner Workspace</p>
          </div>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold capitalize text-emerald-700">
            {user?.shop.status}
          </span>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}

function NavItem({
  icon: Icon,
  label,
  active = false,
  to,
}: {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  to: string;
}) {
  const className = `mb-1 flex items-center gap-3 rounded-lg px-3 py-2.5 ${
    active
      ? 'bg-gradient-to-r from-amber-600 to-orange-500 font-semibold text-white shadow-md shadow-amber-900/20'
      : 'text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900'
  }`;

  const content = (
    <>
      <Icon className="h-4 w-4 shrink-0" />
      <span>{label}</span>
    </>
  );

  return <NavLink to={to} className={className}>{content}</NavLink>;
}
