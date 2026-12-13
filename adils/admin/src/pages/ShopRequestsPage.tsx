import React, { useEffect, useState } from 'react';
import { Check, Loader2, PauseCircle, PlayCircle, RefreshCw, ShieldAlert, Store, Trash2, X } from 'lucide-react';
import { shopOwnersApi, ShopOwnerRequest, ShopOwnerStatus } from '../api/shopOwnersApi';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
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
  const [deleteTarget, setDeleteTarget] = useState<ShopOwnerRequest | null>(null);
  const [warnTarget, setWarnTarget] = useState<ShopOwnerRequest | null>(null);
  const [warnSeverity, setWarnSeverity] = useState<'notice' | 'warning' | 'final_warning'>('warning');
  const [warnTitle, setWarnTitle] = useState('');
  const [warnMessage, setWarnMessage] = useState('');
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
    const reason =
      status === 'rejected'
        ? window.prompt('Enter a reason for rejecting this shop request:')?.trim()
        : status === 'suspended'
          ? window.prompt('Enter a reason for suspending this shop (optional):')?.trim() || ''
          : '';
    if (status === 'rejected' && !reason) return;

    setUpdatingId(request._id);
    try {
      await shopOwnersApi.updateStatus(request._id, status, reason || '');
      success(`Shop status updated to ${status}.`);
      await loadRequests();
    } catch (requestError: any) {
      toastError(requestError.message || 'Unable to update shop request.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDeleteShop = async () => {
    if (!deleteTarget) return;
    setUpdatingId(deleteTarget._id);
    try {
      await shopOwnersApi.deleteShop(deleteTarget._id);
      success(`Shop "${deleteTarget.shop.name}" deleted.`);
      setDeleteTarget(null);
      await loadRequests();
    } catch (requestError: any) {
      toastError(requestError.message || 'Unable to delete shop.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleIssueWarning = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!warnTarget) return;
    setUpdatingId(warnTarget._id);
    try {
      await shopOwnersApi.warnShop(warnTarget._id, {
        severity: warnSeverity,
        title: warnTitle.trim(),
        message: warnMessage.trim(),
      });
      success(`Warning issued to "${warnTarget.shop.name}".`);
      setWarnTarget(null);
      setWarnTitle('');
      setWarnMessage('');
    } catch (requestError: any) {
      toastError(requestError.message || 'Unable to issue warning.');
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
                      {request.shop.status === 'suspended' ? (
                        <button
                          type="button"
                          onClick={() => updateStatus(request, 'approved')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <PlayCircle className="h-3.5 w-3.5" /> Reactivate
                        </button>
                      ) : request.shop.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => updateStatus(request, 'approved')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" /> Approve
                        </button>
                      )}
                      {request.shop.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => updateStatus(request, 'rejected')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-900 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        >
                          <X className="h-3.5 w-3.5" /> Reject
                        </button>
                      )}
                      {request.shop.status === 'approved' && (
                        <button
                          type="button"
                          onClick={() => updateStatus(request, 'suspended')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100"
                        >
                          <PauseCircle className="h-3.5 w-3.5" /> Suspend
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setWarnTarget(request);
                          setWarnSeverity('warning');
                          setWarnTitle('');
                          setWarnMessage('');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800"
                      >
                        <ShieldAlert className="h-3.5 w-3.5 text-amber-600" /> Warn
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(request)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-900 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </>
                  )}
                </div>
              </div>
            </article>
          ))
        )}
      </div>

      {warnTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs">
          <form
            onSubmit={handleIssueWarning}
            className="bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                Issue Warning to {warnTarget.shop.name}
              </h3>
              <button type="button" onClick={() => setWarnTarget(null)} className="text-stone-400 hover:text-stone-600">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">Severity</label>
              <select
                value={warnSeverity}
                onChange={(e) => setWarnSeverity(e.target.value as 'notice' | 'warning' | 'final_warning')}
                className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
              >
                <option value="notice">Notice</option>
                <option value="warning">Official Warning</option>
                <option value="final_warning">Final Warning</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">Title</label>
              <input
                type="text"
                required
                value={warnTitle}
                onChange={(e) => setWarnTitle(e.target.value)}
                placeholder="e.g., Hygiene or packaging notice"
                className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">Message</label>
              <textarea
                rows={4}
                required
                value={warnMessage}
                onChange={(e) => setWarnMessage(e.target.value)}
                placeholder="Write warning instructions for the shop owner..."
                className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setWarnTarget(null)}
                className="px-4 py-2 rounded-lg text-xs font-medium text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updatingId === warnTarget._id}
                className="px-4 py-2 rounded-lg bg-amber-600 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                Send Warning
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title={`Delete shop "${deleteTarget?.shop.name}"?`}
        message="This permanently removes the shop owner account and all products belonging to this shop."
        confirmLabel="Delete Shop"
        variant="danger"
        isLoading={Boolean(deleteTarget && updatingId === deleteTarget._id)}
        onConfirm={() => void handleDeleteShop()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
