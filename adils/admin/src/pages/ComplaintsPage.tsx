import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import {
  AdminComplaint,
  ComplaintCounts,
  ComplaintStatus,
  complaintsApi,
  WarningSeverity,
} from '../api/complaintsApi';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorState } from '../components/common/ErrorState';
import { useToast } from '../context/ToastContext';

type FilterTab = ComplaintStatus | 'all';

const TABS: { key: FilterTab; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'open', label: 'Open' },
  { key: 'under_review', label: 'Under Review' },
  { key: 'resolved', label: 'Resolved' },
  { key: 'dismissed', label: 'Dismissed' },
];

const STATUS_BADGE: Record<ComplaintStatus, string> = {
  open: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  under_review: 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300',
  resolved: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  dismissed: 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300',
};

export function ComplaintsPage() {
  const [complaints, setComplaints] = useState<AdminComplaint[]>([]);
  const [counts, setCounts] = useState<ComplaintCounts>({
    all: 0,
    open: 0,
    under_review: 0,
    resolved: 0,
    dismissed: 0,
  });
  const [filter, setFilter] = useState<FilterTab>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [warnTarget, setWarnTarget] = useState<AdminComplaint | null>(null);
  const [warnSeverity, setWarnSeverity] = useState<WarningSeverity>('warning');
  const [warnTitle, setWarnTitle] = useState('');
  const [warnMessage, setWarnMessage] = useState('');
  const [resolveOnWarn, setResolveOnWarn] = useState(false);

  const [shopActionTarget, setShopActionTarget] = useState<{
    complaint: AdminComplaint;
    action: 'suspend' | 'reactivate' | 'delete';
  } | null>(null);
  const [actionReason, setActionReason] = useState('');

  const { success, error: toastError } = useToast();

  const loadComplaints = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await complaintsApi.getAll(filter);
      const list = res.data?.complaints || res.complaints || [];
      const nextCounts = res.data?.counts || res.counts;
      setComplaints(list);
      if (nextCounts) setCounts(nextCounts);
    } catch (err: any) {
      setError(err.message || 'Unable to load customer complaints.');
    } finally {
      setIsLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void loadComplaints();
  }, [loadComplaints]);

  const handleStatusChange = async (complaint: AdminComplaint, status: ComplaintStatus) => {
    setBusyId(complaint._id);
    try {
      await complaintsApi.updateStatus(complaint._id, status, complaint.adminNote || '');
      success(`Complaint marked ${status.replace('_', ' ')}.`);
      await loadComplaints();
    } catch (err: any) {
      toastError(err.message || 'Unable to update complaint status.');
    } finally {
      setBusyId(null);
    }
  };

  const openWarnModal = (complaint: AdminComplaint) => {
    setWarnTarget(complaint);
    setWarnSeverity('warning');
    setWarnTitle(`Customer complaint: ${complaint.subject}`.slice(0, 120));
    setWarnMessage('');
    setResolveOnWarn(false);
  };

  const handleIssueWarning = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!warnTarget) return;
    if (warnTitle.trim().length < 3 || warnMessage.trim().length < 5) {
      toastError('Enter a warning title and message.');
      return;
    }

    setBusyId(warnTarget._id);
    try {
      await complaintsApi.issueWarning(warnTarget._id, {
        severity: warnSeverity,
        title: warnTitle.trim(),
        message: warnMessage.trim(),
        resolveComplaint: resolveOnWarn,
      });
      success(`Warning issued to ${warnTarget.shopName}.`);
      setWarnTarget(null);
      await loadComplaints();
    } catch (err: any) {
      toastError(err.message || 'Could not issue warning.');
    } finally {
      setBusyId(null);
    }
  };

  const confirmShopAction = async () => {
    if (!shopActionTarget) return;
    const { complaint, action } = shopActionTarget;
    setBusyId(complaint._id);
    try {
      await complaintsApi.takeShopAction(complaint._id, action, actionReason.trim());
      const label =
        action === 'suspend'
          ? 'Shop suspended'
          : action === 'reactivate'
            ? 'Shop reactivated'
            : 'Shop deleted';
      success(`${label} (${complaint.shopName}).`);
      setShopActionTarget(null);
      setActionReason('');
      await loadComplaints();
    } catch (err: any) {
      toastError(err.message || 'Could not complete shop action.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
            Customer Complaints
          </h1>
          <p className="text-xs text-stone-600 dark:text-stone-400 mt-1">
            Main Admin view only — review shop complaints, issue warnings, or suspend/reactivate/delete shops.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadComplaints()}
          disabled={isLoading}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-1 rounded-lg bg-stone-100 dark:bg-stone-800/60 p-1 w-fit">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              filter === tab.key
                ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 shadow-sm'
                : 'text-stone-600 dark:text-stone-400'
            }`}
          >
            {tab.label} ({counts[tab.key] ?? 0})
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 divide-y divide-stone-100 dark:divide-stone-800">
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-xs text-stone-500">
            <Loader2 className="h-4 w-4 animate-spin text-amber-600" />
            Loading complaints...
          </div>
        ) : error ? (
          <div className="p-6">
            <ErrorState message={error} onRetry={loadComplaints} />
          </div>
        ) : complaints.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={AlertTriangle}
              title="No complaints found"
              description="Customer complaints against shops will appear here for Main Admin action."
            />
          </div>
        ) : (
          complaints.map((complaint) => {
            const linkedShop = complaint.shopOwner;
            const shopStatus = linkedShop?.shop?.status;
            const isBusy = busyId === complaint._id;

            return (
              <article key={complaint._id} className="p-4 sm:p-5 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-stone-900 dark:text-stone-100">
                        <Store className="h-4 w-4 text-amber-600" />
                        {complaint.shopName}
                      </span>
                      {shopStatus ? (
                        <span className="rounded-full bg-stone-100 dark:bg-stone-800 px-2 py-0.5 text-[10px] capitalize text-stone-700 dark:text-stone-300">
                          Shop: {shopStatus}
                        </span>
                      ) : (
                        <span className="rounded-full bg-stone-100 dark:bg-stone-800 px-2 py-0.5 text-[10px] text-stone-500">
                          {complaint.actionTaken === 'shop_deleted' ? 'Shop Deleted' : 'Unlinked Shop'}
                        </span>
                      )}
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold capitalize ${STATUS_BADGE[complaint.status]}`}>
                        {complaint.status.replace('_', ' ')}
                      </span>
                      <span className="rounded-full bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 text-[10px] capitalize text-amber-800 dark:text-amber-300">
                        {complaint.category.replace('_', ' ')}
                      </span>
                    </div>

                    <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                      {complaint.subject}
                    </h2>
                    <p className="text-xs leading-relaxed text-stone-600 dark:text-stone-400 max-w-3xl">
                      {complaint.description}
                    </p>
                    <p className="text-[11px] text-stone-500">
                      Reported by <span className="font-medium text-stone-700 dark:text-stone-300">{complaint.customerName}</span> ({complaint.customerEmail})
                      {complaint.orderReference ? ` · Order ${complaint.orderReference}` : ''}
                      {' · '}
                      {new Date(complaint.createdAt).toLocaleString()}
                    </p>

                    {complaint.actionTaken && complaint.actionTaken !== 'none' && (
                      <p className="text-xs font-medium text-purple-700 dark:text-purple-300 capitalize">
                        Action taken: {complaint.actionTaken.replaceAll('_', ' ')}
                      </p>
                    )}
                    {complaint.adminNote && (
                      <p className="rounded-lg bg-stone-50 dark:bg-stone-800/70 px-3 py-2 text-xs text-stone-700 dark:text-stone-300 max-w-2xl">
                        <span className="font-semibold">Admin note:</span> {complaint.adminNote}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 lg:justify-end shrink-0">
                    {isBusy ? (
                      <span className="inline-flex items-center gap-1.5 text-xs text-stone-500">
                        <Loader2 className="h-4 w-4 animate-spin" /> Working...
                      </span>
                    ) : (
                      <>
                        {linkedShop && (
                          <>
                            <button
                              type="button"
                              onClick={() => openWarnModal(complaint)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                            >
                              <ShieldAlert className="h-3.5 w-3.5" />
                              Issue Warning
                            </button>

                            {shopStatus === 'suspended' ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setActionReason('');
                                  setShopActionTarget({ complaint, action: 'reactivate' });
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                <PlayCircle className="h-3.5 w-3.5" />
                                Reactivate Shop
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setActionReason('');
                                  setShopActionTarget({ complaint, action: 'suspend' });
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100"
                              >
                                <PauseCircle className="h-3.5 w-3.5" />
                                Suspend Shop
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setActionReason('');
                                setShopActionTarget({ complaint, action: 'delete' });
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete Shop
                            </button>
                          </>
                        )}

                        {complaint.status !== 'resolved' && (
                          <button
                            type="button"
                            onClick={() => void handleStatusChange(complaint, 'resolved')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Resolve
                          </button>
                        )}
                        {complaint.status === 'open' && (
                          <button
                            type="button"
                            onClick={() => void handleStatusChange(complaint, 'dismissed')}
                            className="rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-2 text-xs font-semibold text-stone-600 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800"
                          >
                            Dismiss
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Issue Warning Modal */}
      {warnTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs">
          <form
            onSubmit={handleIssueWarning}
            className="bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                Issue Warning to {warnTarget.shopName}
              </h3>
              <button
                type="button"
                onClick={() => setWarnTarget(null)}
                className="text-stone-400 hover:text-stone-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                Severity
              </label>
              <select
                value={warnSeverity}
                onChange={(e) => setWarnSeverity(e.target.value as WarningSeverity)}
                className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
              >
                <option value="notice">Notice</option>
                <option value="warning">Official Warning</option>
                <option value="final_warning">Final Warning (Suspension Risk)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                Warning Title
              </label>
              <input
                type="text"
                value={warnTitle}
                onChange={(e) => setWarnTitle(e.target.value)}
                required
                className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                Warning Message for Shop Owner
              </label>
              <textarea
                rows={4}
                value={warnMessage}
                onChange={(e) => setWarnMessage(e.target.value)}
                placeholder="Explain the policy or quality issue and required corrective action..."
                required
                className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300">
              <input
                type="checkbox"
                checked={resolveOnWarn}
                onChange={(e) => setResolveOnWarn(e.target.checked)}
                className="rounded border-stone-300"
              />
              Mark complaint as resolved after issuing warning
            </label>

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
                disabled={busyId === warnTarget._id}
                className="px-4 py-2 rounded-lg bg-amber-600 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {busyId === warnTarget._id ? 'Sending...' : 'Send Warning'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Shop Action (Suspend / Reactivate / Delete) */}
      <ConfirmDialog
        isOpen={Boolean(shopActionTarget)}
        title={
          shopActionTarget?.action === 'delete'
            ? `Delete shop "${shopActionTarget.complaint.shopName}"?`
            : shopActionTarget?.action === 'suspend'
              ? `Suspend shop "${shopActionTarget.complaint.shopName}"?`
              : `Reactivate shop "${shopActionTarget?.complaint.shopName}"?`
        }
        message={
          shopActionTarget?.action === 'delete'
            ? 'This permanently deletes the shop owner account, removes all of its products, and resolves this complaint.'
            : shopActionTarget?.action === 'suspend'
              ? 'Temporarily suspending this shop will disable their portal access and hide their products from customers until reactivated.'
              : 'Reactivating this shop will restore their portal access and make their products visible again.'
        }
        confirmLabel={
          shopActionTarget?.action === 'delete'
            ? 'Delete Shop'
            : shopActionTarget?.action === 'suspend'
              ? 'Suspend Shop'
              : 'Reactivate Shop'
        }
        variant={shopActionTarget?.action === 'reactivate' ? 'primary' : 'danger'}
        isLoading={Boolean(shopActionTarget && busyId === shopActionTarget.complaint._id)}
        onConfirm={() => void confirmShopAction()}
        onCancel={() => setShopActionTarget(null)}
      />
    </div>
  );
}
