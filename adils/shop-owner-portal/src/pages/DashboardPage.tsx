import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  Check,
  Loader2,
  Package,
  RefreshCw,
  ShieldAlert,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import { shopOwnerApi, type ShopOwnerDashboard, type ShopOwnerWarning } from '../api/shopOwnerApi';
import { PortalLayout } from '../components/PortalLayout';
import { useShopOwnerAuth } from '../context/ShopOwnerAuthContext';

function money(value: number) {
  return `Rs. ${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function DashboardPage() {
  const { user } = useShopOwnerAuth();
  const [dashboard, setDashboard] = useState<ShopOwnerDashboard | null>(null);
  const [warnings, setWarnings] = useState<ShopOwnerWarning[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const [dashData, warningList] = await Promise.all([
        shopOwnerApi.getDashboard(),
        shopOwnerApi.getWarnings().catch(() => [] as ShopOwnerWarning[]),
      ]);
      setDashboard(dashData);
      setWarnings(warningList);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load dashboard data.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const acknowledgeWarning = async (warningId: string) => {
    try {
      const updated = await shopOwnerApi.acknowledgeWarning(warningId);
      setWarnings((prev) => prev.map((w) => (w._id === warningId ? updated : w)));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const stats = dashboard?.stats;
  const maxSales = Math.max(1, ...(dashboard?.salesByDay.map((point) => point.sales) || []));

  return (
    <PortalLayout>
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-stone-950 via-stone-900 to-amber-950 px-5 py-6 text-white shadow-lg shadow-stone-900/10 sm:px-7">
          <div className="pointer-events-none absolute -right-10 -top-20 h-56 w-56 rounded-full border-[28px] border-amber-400/10" />
          <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-amber-300"><BarChart3 className="h-5 w-5" /></div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300">Shop overview</p>
                <h1 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">Welcome, {user?.name}</h1>
                <p className="mt-1 text-xs text-stone-300">{user?.shop.name} · shop operations at a glance</p>
              </div>
            </div>
            <button type="button" onClick={() => void loadDashboard()} disabled={isLoading} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/15 disabled:opacity-50">
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        </section>

        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="flex-1">{error}</span>
            <button type="button" onClick={() => void loadDashboard()} className="font-semibold underline">Retry</button>
          </div>
        )}

        {warnings.some((w) => !w.acknowledged) && (
          <section className="space-y-2">
            {warnings.filter((w) => !w.acknowledged).map((w) => (
              <div
                key={w._id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950"
              >
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <div>
                    <p className="font-bold">
                      Main Admin {w.severity.replace('_', ' ').toUpperCase()}: {w.title}
                    </p>
                    <p className="mt-0.5 text-amber-900">{w.message}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void acknowledgeWarning(w._id)}
                  className="inline-flex shrink-0 items-center gap-1.5 self-start sm:self-center rounded-lg bg-amber-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-800"
                >
                  <Check className="h-3.5 w-3.5" /> Acknowledge
                </button>
              </div>
            ))}
          </section>
        )}

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard icon={TrendingUp} label="Sales" value={stats ? money(stats.totalSales) : '—'} detail="Your non-cancelled order items" />
          <StatCard icon={ShoppingBag} label="Orders" value={stats?.totalOrders ?? '—'} detail={`${stats?.pendingOrders ?? 0} pending fulfilment`} />
          <StatCard icon={Package} label="Products" value={stats?.totalProducts ?? '—'} detail="Products in your shop" />
          <StatCard icon={AlertCircle} label="Low stock" value={stats?.lowStockCount ?? '—'} detail="Five or fewer items remaining" />
        </section>

        {isLoading && !dashboard ? (
          <div className="flex items-center justify-center gap-2 rounded-xl border border-stone-200 bg-white py-16 text-xs text-stone-500">
            <Loader2 className="h-4 w-4 animate-spin text-amber-600" /> Loading shop performance...
          </div>
        ) : dashboard && (
          <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
            <section className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-stone-900">Sales overview</h2>
                  <p className="mt-0.5 text-[11px] text-stone-500">Daily sales from your shop items · last 7 days</p>
                </div>
                <span className="rounded-lg bg-amber-50 p-2 text-amber-700"><BarChart3 className="h-4 w-4" /></span>
              </div>
              <div className="mt-6 flex h-44 items-end gap-2 border-b border-stone-100 px-1">
                {dashboard.salesByDay.map((point) => {
                  const height = point.sales > 0 ? Math.max(10, (point.sales / maxSales) * 100) : 3;
                  return (
                    <div key={point.date} className="group flex h-full flex-1 flex-col items-center justify-end gap-2">
                      <span className="hidden text-[9px] text-stone-500 group-hover:block">{point.sales ? money(point.sales) : ''}</span>
                      <div className="w-full max-w-10 rounded-t-md bg-gradient-to-t from-orange-500 to-amber-400 transition-all group-hover:from-orange-600 group-hover:to-amber-500" style={{ height: `${height}%` }} title={`${point.label}: ${money(point.sales)}`} />
                      <span className="mb-2 text-[9px] font-medium text-stone-500">{point.label}</span>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-stone-100 p-4">
                <div>
                  <h2 className="text-sm font-bold text-stone-900">Recent orders</h2>
                  <p className="mt-0.5 text-[11px] text-stone-500">Latest orders containing your products</p>
                </div>
                <Link to="/orders" className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 hover:underline">View all <ArrowUpRight className="h-3 w-3" /></Link>
              </div>
              {dashboard.recentOrders.length ? (
                <div className="divide-y divide-stone-100">
                  {dashboard.recentOrders.map((order) => (
                    <Link key={order.id} to="/orders" className="flex items-center justify-between gap-3 p-4 transition hover:bg-stone-50">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-stone-900">{order.orderNumber}</p>
                        <p className="mt-1 truncate text-[10px] text-stone-500">{order.customer.name} · {order.items.length} item{order.items.length === 1 ? '' : 's'}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-mono text-xs font-bold text-stone-800">{money(order.subtotal)}</p>
                        <p className="mt-1 text-[9px] capitalize text-stone-400">{order.items[0]?.status.replaceAll('_', ' ')}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="px-5 py-12 text-center">
                  <ShoppingBag className="mx-auto h-5 w-5 text-stone-300" />
                  <p className="mt-2 text-xs font-semibold text-stone-700">No orders yet</p>
                  <p className="mt-1 text-[10px] text-stone-500">Orders for your products will appear here.</p>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </PortalLayout>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: typeof TrendingUp;
  label: string;
  value: string | number;
  detail: string;
}) {
  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium text-stone-500">{label}</p>
          <p className="mt-2 text-xl font-bold tracking-tight text-stone-900">{value}</p>
        </div>
        <span className="rounded-lg bg-amber-100 p-2 text-amber-800"><Icon className="h-4 w-4" /></span>
      </div>
      <p className="mt-2 text-[10px] text-stone-500">{detail}</p>
    </div>
  );
}
