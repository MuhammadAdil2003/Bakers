import React, { useEffect, useState } from 'react';
import { Check, Loader2, RefreshCw, Store, X } from 'lucide-react';
import { shopOwnersApi, ShopOwnerRequest, ShopOwnerStatus } from '../api/shopOwnersApi';
import { ErrorState } from '../components/common/ErrorState';
import { EmptyState } from '../components/common/EmptyState';
import { useToast } from '../context/ToastContext';

type RequestFilter = ShopOwnerStatus | 'all';

const filters: RequestFilter[] = ['pending', 'approved', 'rejected', 'suspended', 'all'];

export function ShopRequestsPage() {
  const [requests, setRequests] = useState<ShopOwnerRequest[]>([]);
  const [filter, setFilter] = useState<RequestFilter>('pending');
  const [isLoading, setIsLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { success, error: toastError } = useToast();

  const loadRequests = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await shopOwnersApi.getRequests(filter);
      setRequests(response.requests || []);
    } catch (requestError: any) {
      setError(requestError.message || 'Unable to load shop requests.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadRequests();
  }, [filter]);

  const updateStatus = async (
    request: ShopOwnerRequest,
    status: Exclude<ShopOwnerStatus, 'pending'>
  ) => {
    const reason = status === 'rejected'
      ? window.prompt('Enter a reason for rejecting this shop request:')?.trim()
      : '';
    if (status === 'rejected' && !reason) return;

    setUpdatingId(request._id);
    try {
      await shopOwnersApi.updateStatus(request._id, status, reason || '');
      success(`Shop request ${status}.`);
      await loadRequests();
    } catch (requestError: any) {
      toastError(requestError.message || 'Unable to update shop request.');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
            Shop Requests
          </h1>
          <p className="text-xs text-stone-600 dark:text-stone-400 mt-1">
            Review and manage shop owner applications.
          </p>
        </div>
        <button
          type="button"
          onClick={loadRequests}
          disabled={isLoading}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-1 rounded-lg bg-stone-100 dark:bg-stone-800/60 p-1 w-fit">
        {filters.map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setFilter(status)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize ${
              filter === status
                ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 shadow-sm'
                : 'text-stone-600 dark:text-stone-400'
            }`}
          >
            {status === 'all' ? 'All requests' : status}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 divide-y divide-stone-100 dark:divide-stone-800">
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-xs text-stone-500">
            <Loader2 className="h-4 w-4 animate-spin text-amber-600" />
            Loading shop requests...
          </div>
        ) : error ? (
          <div className="p-6"><ErrorState message={error} onRetry={loadRequests} /></div>
        ) : requests.length === 0 ? (
          <div className="p-6">
            <EmptyState icon={Store} title="No shop requests" description={`There are no ${filter === 'all' ? '' : `${filter} `}shop owner requests.`} />
          </div>
        ) : (
          requests.map((request) => (
            <article key={request._id} className="p-4 sm:p-5">
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="flex gap-3 min-w-0">
                  {request.shop.logo ? (
                    <img
                      src={`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}${request.shop.logo}`}
                      alt=""
                      className="h-12 w-12 rounded-lg object-cover border border-stone-200 dark:border-stone-700"
                    />
                  ) : (
                    <div className="h-12 w-12 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 flex items-center justify-center">
                      <Store className="h-5 w-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">{request.shop.name}</h2>
                      <span className="rounded-full bg-stone-100 dark:bg-stone-800 px-2 py-0.5 text-[10px] capitalize text-stone-600 dark:text-stone-300">
                        {request.shop.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-stone-600 dark:text-stone-400">
                      {request.name} · {request.email}{request.phone ? ` · ${request.phone}` : ''}
                    </p>
                    <p className="mt-1 text-xs text-stone-500">{request.shop.address}</p>
                    {request.shop.description && (
                      <p className="mt-2 max-w-3xl text-xs leading-relaxed text-stone-600 dark:text-stone-400">
                        {request.shop.description}
                      </p>
                    )}
                    {request.shop.status === 'rejected' && request.shop.rejectionReason && (
                      <p className="mt-2 text-xs text-rose-700 dark:text-rose-300">
                        Rejection reason: {request.shop.rejectionReason}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 lg:justify-end">
                  {updatingId === request._id ? (
                    <span className="inline-flex items-center gap-2 text-xs text-stone-500">
                      <Loader2 className="h-4 w-4 animate-spin" /> Saving
                    </span>
                  ) : (
                    <>
                      {request.shop.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => updateStatus(request, 'approved')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" /> Approve
                        </button>
                      )}
                      {request.shop.status !== 'rejected' && (
                        <button
                          type="button"
                          onClick={() => updateStatus(request, 'rejected')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-900 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        >
                          <X className="h-3.5 w-3.5" /> Reject
                        </button>
                      )}
                      {request.shop.status !== 'suspended' && request.shop.status === 'approved' && (
                        <button
                          type="button"
                          onClick={() => updateStatus(request, 'suspended')}
                          className="rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800"
                        >
                          Suspend
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
}
