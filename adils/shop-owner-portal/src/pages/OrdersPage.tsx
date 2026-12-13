import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  Loader2,
  MapPin,
  PackageCheck,
  RefreshCw,
  Search,
  ShoppingBag,
} from 'lucide-react';
import {
  shopOwnerApi,
  type ShopOrderStatus,
  type ShopOwnerOrder,
  type ShopOwnerOrderItem,
} from '../api/shopOwnerApi';
import { PortalLayout } from '../components/PortalLayout';

const nextStatuses: Record<ShopOrderStatus, ShopOrderStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['preparing', 'cancelled'],
  preparing: ['ready_for_pickup', 'out_for_delivery', 'cancelled'],
  ready_for_pickup: ['delivered', 'cancelled'],
  out_for_delivery: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

const statusFilters: Array<'all' | ShopOrderStatus> = [
  'all',
  'pending',
  'confirmed',
  'preparing',
  'ready_for_pickup',
  'out_for_delivery',
  'delivered',
  'cancelled',
];

function statusLabel(status: string) {
  return status.replaceAll('_', ' ');
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function formatMoney(value: number) {
  return `Rs. ${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function OrdersPage() {
  const [orders, setOrders] = useState<ShopOwnerOrder[]>([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<{ page: number; limit: number; total: number; totalPages: number } | null>(null);
  const [filter, setFilter] = useState<'all' | ShopOrderStatus>('all');
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [updatingItemId, setUpdatingItemId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadOrders = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const result = await shopOwnerApi.getOrders(page, 20);
      setOrders(result.orders);
      setPagination(result.pagination);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load your orders.');
    } finally {
      setIsLoading(false);
    }
  }, [page]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    return orders
      .map((order) => ({
        ...order,
        items: order.items.filter((item) => filter === 'all' || item.status === filter),
      }))
      .filter((order) => order.items.length > 0)
      .filter((order) => !query || [
        order.orderNumber,
        order.customer.name,
        order.customer.phone,
        ...order.items.map((item) => item.title),
      ].join(' ').toLowerCase().includes(query));
  }, [filter, orders, search]);

  const updateStatus = async (order: ShopOwnerOrder, item: ShopOwnerOrderItem, status: ShopOrderStatus) => {
    setUpdatingItemId(item.id);
    setError('');
    setMessage('');
    try {
      const updated = await shopOwnerApi.updateOrderItemStatus(order.id, item.id, { status });
      setOrders((current) => current.map((currentOrder) => currentOrder.id === updated.id ? updated : currentOrder));
      setMessage(`Order ${order.orderNumber} item updated to ${statusLabel(status)}.`);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update order status.');
    } finally {
      setUpdatingItemId(null);
    }
  };

  const updateEta = async (order: ShopOwnerOrder, item: ShopOwnerOrderItem, estimatedDeliveryAt: string | null) => {
    setUpdatingItemId(item.id);
    setError('');
    setMessage('');
    try {
      const updated = await shopOwnerApi.updateOrderItemStatus(order.id, item.id, { estimatedDeliveryAt });
      setOrders((current) => current.map((currentOrder) => currentOrder.id === updated.id ? updated : currentOrder));
      setMessage(`Delivery estimate for ${item.title} updated.`);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update delivery estimate.');
    } finally {
      setUpdatingItemId(null);
    }
  };

  const totalItems = orders.reduce((count, order) => count + order.items.length, 0);
  const activeOrders = orders.filter((order) => order.items.some((item) => !['delivered', 'cancelled'].includes(item.status))).length;

  return (
    <PortalLayout>
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-stone-950 via-stone-900 to-amber-950 px-5 py-6 text-white shadow-lg shadow-stone-900/10 sm:px-7">
          <div className="pointer-events-none absolute -right-10 -top-20 h-56 w-56 rounded-full border-[28px] border-amber-400/10" />
          <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300">Shop fulfilment</p>
              <h1 className="mt-2 text-xl font-bold tracking-tight sm:text-2xl">Orders</h1>
              <p className="mt-1 max-w-xl text-xs leading-relaxed text-stone-300">Review only the items sold by your shop and move each item through fulfilment.</p>
            </div>
            <button type="button" onClick={() => void loadOrders()} disabled={isLoading} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/15 disabled:opacity-50">
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        </section>

        <section className="grid gap-3 sm:grid-cols-3">
          <StatCard icon={ShoppingBag} label="Orders" value={pagination?.total ?? orders.length} detail="Orders containing your products" />
          <StatCard icon={PackageCheck} label="Your items" value={totalItems} detail="Items assigned to your shop" />
          <StatCard icon={Clock3} label="In progress" value={activeOrders} detail="Not yet delivered or cancelled" />
        </section>

        {(error || message) && (
          <div role={error ? 'alert' : 'status'} className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs ${error ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
            {error && <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
            {!error && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
            <span>{error || message}</span>
          </div>
        )}

        <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-stone-100 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-bold text-stone-900">Recent orders</h2>
                <p className="mt-0.5 text-[11px] text-stone-500">Customer order totals and other shops’ items are not shown.</p>
              </div>
              <label className="relative block w-full sm:max-w-xs">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search order or customer..." className="w-full rounded-lg border border-stone-200 bg-stone-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100" />
              </label>
            </div>
            <div className="flex gap-1 overflow-x-auto rounded-lg bg-stone-100 p-1">
              {statusFilters.map((status) => (
                <button key={status} type="button" onClick={() => setFilter(status)} className={`whitespace-nowrap rounded-md px-2.5 py-1.5 text-[10px] font-semibold capitalize transition ${filter === status ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500 hover:text-stone-800'}`}>
                  {status === 'all' ? `All (${pagination?.total ?? orders.length})` : statusLabel(status)}
                </button>
              ))}
            </div>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-xs text-stone-500"><Loader2 className="h-4 w-4 animate-spin text-amber-600" /> Loading orders...</div>
          ) : error && orders.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-xs text-stone-600">{error}</p>
              <button type="button" onClick={() => void loadOrders()} className="mt-3 text-xs font-semibold text-amber-800 hover:underline">Try again</button>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="px-5 py-14 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700"><ShoppingBag className="h-5 w-5" /></div>
              <h3 className="mt-3 text-sm font-bold text-stone-900">{orders.length ? 'No matching orders' : 'No shop orders yet'}</h3>
              <p className="mt-1 text-xs text-stone-500">{orders.length ? 'Try another filter or search.' : 'Orders containing your products will appear here.'}</p>
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {filteredOrders.map((order) => (
                <article key={order.id} className="p-4 sm:p-5">
                  <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-stone-900">{order.orderNumber}</h3>
                        <span className="rounded-full bg-stone-100 px-2.5 py-1 text-[10px] font-semibold capitalize text-stone-600">{statusLabel(order.status)}</span>
                        {order.paymentStatus && <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold capitalize text-emerald-700">Payment {order.paymentStatus}</span>}
                      </div>
                      <p className="mt-1 text-[11px] text-stone-500">{formatDate(order.createdAt)} · {order.customer.name}</p>
                      {order.customer.phone && <p className="mt-0.5 text-[11px] text-stone-500">{order.customer.phone}</p>}
                    </div>
                    <p className="font-mono text-sm font-bold text-stone-900">{formatMoney(order.subtotal)} <span className="font-sans text-[10px] font-medium text-stone-400">your items</span></p>
                  </header>

                  {order.shippingAddress && (
                    <p className="mt-3 flex items-start gap-1.5 text-[11px] text-stone-500">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                      {[order.shippingAddress.street || order.shippingAddress.addressLine, order.shippingAddress.city, order.shippingAddress.state, order.shippingAddress.postalCode || order.shippingAddress.zipCode, order.shippingAddress.country].filter(Boolean).join(', ')}
                    </p>
                  )}
                  {order.specialNotes && <p className="mt-2 rounded-lg bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900">Note: {order.specialNotes}</p>}

                  <div className="mt-4 space-y-3">
                    {order.items.map((item) => (
                      <OrderItemRow
                        key={item.id}
                        item={item}
                        isUpdating={updatingItemId === item.id}
                        onStatusChange={(status) => void updateStatus(order, item, status)}
                        onEtaChange={(estimatedDeliveryAt) => void updateEta(order, item, estimatedDeliveryAt)}
                      />
                    ))}
                  </div>
                </article>
              ))}
            </div>
          )}
          {!isLoading && pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-stone-100 px-4 py-3">
              <p className="text-[10px] text-stone-500">Page {pagination.page} of {pagination.totalPages} · {pagination.total} orders</p>
              <div className="flex gap-2">
                <button type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)} className="rounded-lg border border-stone-200 px-3 py-1.5 text-[10px] font-semibold text-stone-600 disabled:opacity-40">Previous</button>
                <button type="button" disabled={page >= pagination.totalPages} onClick={() => setPage((current) => current + 1)} className="rounded-lg border border-stone-200 px-3 py-1.5 text-[10px] font-semibold text-stone-600 disabled:opacity-40">Next</button>
              </div>
            </div>
          )}
        </section>
      </div>
    </PortalLayout>
  );
}

function OrderItemRow({
  item,
  isUpdating,
  onStatusChange,
  onEtaChange,
}: {
  item: ShopOwnerOrderItem;
  isUpdating: boolean;
  onStatusChange: (status: ShopOrderStatus) => void;
  onEtaChange: (estimatedDeliveryAt: string | null) => void;
}) {
  const [etaInput, setEtaInput] = useState(() => toDateTimeLocal(item.estimatedDeliveryAt));
  const availableStatuses = nextStatuses[item.status];
  useEffect(() => {
    setEtaInput(toDateTimeLocal(item.estimatedDeliveryAt));
  }, [item.estimatedDeliveryAt]);

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-stone-100 bg-stone-50/70 p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        {item.image ? (
          <img src={item.image.startsWith('http') ? item.image : `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}${item.image}`} alt="" className="h-12 w-12 shrink-0 rounded-lg border border-stone-200 object-cover" />
        ) : (
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-white text-amber-700"><PackageCheck className="h-4 w-4" /></div>
        )}
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-stone-900">{item.title}</p>
          <p className="mt-1 text-[10px] text-stone-500">{item.quantity} × {formatMoney(item.price)} · {formatMoney(item.quantity * item.price)}</p>
        </div>
      </div>
      <div className="flex w-full flex-col gap-2 sm:w-auto sm:min-w-64">
        <div className="flex items-center justify-end gap-2">
          {isUpdating ? (
            <span className="inline-flex items-center gap-1.5 text-[10px] text-stone-500"><Loader2 className="h-3 w-3 animate-spin" /> Updating</span>
          ) : availableStatuses.length ? (
            <select value={item.status} onChange={(event) => onStatusChange(event.target.value as ShopOrderStatus)} aria-label={`Update status for ${item.title}`} className="rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-[10px] font-semibold capitalize text-stone-700 outline-none focus:border-amber-500">
              <option value={item.status}>{statusLabel(item.status)}</option>
              {availableStatuses.map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}
            </select>
          ) : (
            <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold capitalize ${item.status === 'delivered' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{statusLabel(item.status)}</span>
          )}
        </div>
        <label className="flex flex-wrap items-center justify-end gap-2 text-[10px] font-medium text-stone-500">
          Est. delivery
          <input
            type="datetime-local"
            value={etaInput}
            min={toDateTimeLocal(new Date().toISOString())}
            onChange={(event) => setEtaInput(event.target.value)}
            disabled={isUpdating}
            aria-label={`Estimated delivery for ${item.title}`}
            className="min-w-0 rounded-lg border border-stone-200 bg-white px-2 py-1.5 text-[10px] text-stone-700 outline-none focus:border-amber-500"
          />
          <button
            type="button"
            onClick={() => onEtaChange(etaInput ? new Date(etaInput).toISOString() : null)}
            disabled={isUpdating || !etaInput}
            className="rounded-lg bg-amber-700 px-2.5 py-1.5 text-[10px] font-semibold text-white disabled:opacity-40"
          >
            Save
          </button>
          {item.estimatedDeliveryAt && (
            <button
              type="button"
              onClick={() => onEtaChange(null)}
              disabled={isUpdating}
              className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[10px] font-semibold text-stone-600 disabled:opacity-40"
            >
              Clear
            </button>
          )}
        </label>
      </div>
    </div>
  );
}

function toDateTimeLocal(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function StatCard({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: typeof ShoppingBag;
  label: string;
  value: number;
  detail: string;
}) {
  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-stone-500">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-stone-900">{value}</p>
        </div>
        <span className="rounded-lg bg-amber-100 p-2 text-amber-800"><Icon className="h-4 w-4" /></span>
      </div>
      <p className="mt-2 text-[10px] text-stone-500">{detail}</p>
    </div>
  );
}
