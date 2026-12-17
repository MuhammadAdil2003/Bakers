import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  Edit2,
  ImagePlus,
  Loader2,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Store,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  DealDiscountType,
  dealsApi,
  SpecialDeal,
  UpsertDealInput,
} from '../api/dealsApi';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorState } from '../components/common/ErrorState';
import { useToast } from '../context/ToastContext';

const CATEGORIES = ['All', 'Cakes', 'Pastries', 'Cookies', 'Breads', 'Keto'];
const API_ORIGIN = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

function resolveDealImage(src?: string) {
  if (!src) return '';
  return src.startsWith('/') ? `${API_ORIGIN}${src}` : src;
}

const emptyForm = (): UpsertDealInput => ({
  title: '',
  description: '',
  promoCode: '',
  discountType: 'percentage',
  discountValue: 20,
  badgeText: '',
  minOrderAmount: 0,
  category: 'All',
  image: '',
  expiresAt: null,
  isActive: true,
});

export function DealsPage() {
  const [deals, setDeals] = useState<SpecialDeal[]>([]);
  const [sourceFilter, setSourceFilter] = useState<'all' | 'admin' | 'shop_owner'>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingDeal, setEditingDeal] = useState<SpecialDeal | null>(null);
  const [form, setForm] = useState<UpsertDealInput>(emptyForm());
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SpecialDeal | null>(null);

  const { success, error: toastError } = useToast();

  const loadDeals = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await dealsApi.getAll(sourceFilter);
      const list = Array.isArray(res.data) ? res.data : (res as any).items || [];
      setDeals(list);
    } catch (err: any) {
      setError(err.message || 'Unable to load special deals.');
    } finally {
      setIsLoading(false);
    }
  }, [sourceFilter]);

  useEffect(() => {
    void loadDeals();
  }, [loadDeals]);

  const openCreateModal = () => {
    setEditingDeal(null);
    setForm(emptyForm());
    setImageFile(null);
    setImagePreview('');
    setModalOpen(true);
  };

  const openEditModal = (deal: SpecialDeal) => {
    setEditingDeal(deal);
    setForm({
      title: deal.title,
      description: deal.description || '',
      promoCode: deal.promoCode || '',
      discountType: deal.discountType,
      discountValue: deal.discountValue,
      badgeText: deal.badgeText || '',
      minOrderAmount: deal.minOrderAmount || 0,
      category: deal.category || 'All',
      image: deal.image || '',
      expiresAt: deal.expiresAt ? deal.expiresAt.slice(0, 10) : null,
      isActive: deal.isActive,
    });
    setImageFile(null);
    setImagePreview(resolveDealImage(deal.image));
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.title.trim().length < 3) {
      toastError('Deal title must be at least 3 characters.');
      return;
    }

    setIsSaving(true);
    try {
      const cleanTitle = form.title.trim();
      const cleanDesc = form.description.trim();
      const cleanCode = form.promoCode.trim().toUpperCase();
      const cleanValue = form.discountType === 'free_delivery' ? 0 : Number(form.discountValue || 0);
      const cleanMin = Number(form.minOrderAmount || 0);
      const cleanExpires = form.expiresAt ? new Date(`${form.expiresAt}T23:59:59.000Z`).toISOString() : '';

      let body: UpsertDealInput | FormData;
      if (imageFile) {
        const fd = new FormData();
        fd.append('title', cleanTitle);
        fd.append('description', cleanDesc);
        fd.append('promoCode', cleanCode);
        fd.append('discountType', form.discountType);
        fd.append('discountValue', String(cleanValue));
        fd.append('minOrderAmount', String(cleanMin));
        fd.append('category', form.category || 'All');
        fd.append('isActive', String(form.isActive));
        if (cleanExpires) fd.append('expiresAt', cleanExpires);
        fd.append('image', imageFile);
        body = fd;
      } else {
        body = {
          ...form,
          title: cleanTitle,
          description: cleanDesc,
          promoCode: cleanCode,
          discountValue: cleanValue,
          minOrderAmount: cleanMin,
          image: (form.image || '').trim(),
          expiresAt: cleanExpires || null,
        };
      }

      if (editingDeal) {
        await dealsApi.update(editingDeal._id, body);
        success('Special deal updated.');
      } else {
        await dealsApi.create(body);
        success('Special deal published.');
      }
      setModalOpen(false);
      await loadDeals();
    } catch (err: any) {
      toastError(err.message || 'Could not save special deal.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggle = async (deal: SpecialDeal) => {
    setBusyId(deal._id);
    try {
      await dealsApi.toggle(deal._id);
      success(deal.isActive ? 'Deal paused.' : 'Deal activated.');
      await loadDeals();
    } catch (err: any) {
      toastError(err.message || 'Could not update deal status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget._id);
    try {
      await dealsApi.remove(deleteTarget._id);
      success('Deal deleted.');
      setDeleteTarget(null);
      await loadDeals();
    } catch (err: any) {
      toastError(err.message || 'Could not delete deal.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
            Special Deals & Offers
          </h1>
          <p className="text-xs text-stone-600 dark:text-stone-400 mt-1">
            Manage platform offers and shop-owner deals displayed in the customer App.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadDeals()}
            disabled={isLoading}
            className="inline-flex items-center gap-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-amber-600 to-orange-500 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:from-amber-700 hover:to-orange-600"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Special Deal
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1 rounded-lg bg-stone-100 dark:bg-stone-800/60 p-1 w-fit">
        {[
          { key: 'all', label: 'All Deals' },
          { key: 'admin', label: 'Admin Deals' },
          { key: 'shop_owner', label: 'Shop Owner Deals' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setSourceFilter(tab.key as 'all' | 'admin' | 'shop_owner')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              sourceFilter === tab.key
                ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 shadow-sm'
                : 'text-stone-600 dark:text-stone-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 divide-y divide-stone-100 dark:divide-stone-800">
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-xs text-stone-500">
            <Loader2 className="h-4 w-4 animate-spin text-amber-600" />
            Loading special deals...
          </div>
        ) : error ? (
          <div className="p-6">
            <ErrorState message={error} onRetry={loadDeals} />
          </div>
        ) : deals.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Tag}
              title="No special deals yet"
              description="Add a special deal with an image and discount to feature it in the customer app."
            />
          </div>
        ) : (
          deals.map((deal) => {
            const isBusy = busyId === deal._id;
            const imgSrc = resolveDealImage(deal.image);
            return (
              <article key={deal._id} className="p-4 sm:p-5">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    {imgSrc ? (
                      <img
                        src={imgSrc}
                        alt=""
                        className="h-16 w-16 shrink-0 rounded-xl object-cover border border-stone-200 dark:border-stone-700"
                      />
                    ) : (
                      <div className="h-16 w-16 shrink-0 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 flex items-center justify-center">
                        <Tag className="h-6 w-6" />
                      </div>
                    )}

                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 dark:bg-purple-950/60 px-2.5 py-0.5 text-[10px] font-bold text-purple-800 dark:text-purple-300">
                          <Tag className="h-3 w-3" />
                          {deal.badgeText || `${deal.discountValue}% OFF`}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 dark:bg-stone-800 px-2.5 py-0.5 text-[10px] font-medium text-stone-700 dark:text-stone-300">
                          <Store className="h-3 w-3" />
                          {deal.shopName}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            deal.isActive
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : 'bg-stone-100 text-stone-500 dark:bg-stone-800 dark:text-stone-400'
                          }`}
                        >
                          {deal.isActive ? 'Active' : 'Paused'}
                        </span>
                      </div>

                      <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                        {deal.title}
                      </h2>
                      {deal.description && (
                        <p className="text-xs text-stone-600 dark:text-stone-400 max-w-3xl">
                          {deal.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-stone-500 pt-0.5">
                        {deal.promoCode && (
                          <span>
                            Code: <strong className="font-mono text-purple-700 dark:text-purple-300">{deal.promoCode}</strong>
                          </span>
                        )}
                        <span>Category: {deal.category || 'All'}</span>
                        {deal.minOrderAmount > 0 && <span>Min order: Rs. {deal.minOrderAmount}</span>}
                        {deal.expiresAt && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            Ends {new Date(deal.expiresAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin text-stone-500" />
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(deal)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800"
                        >
                          <Edit2 className="h-3.5 w-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggle(deal)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800"
                        >
                          {deal.isActive ? (
                            <>
                              <PauseCircle className="h-3.5 w-3.5 text-amber-600" /> Pause
                            </>
                          ) : (
                            <>
                              <PlayCircle className="h-3.5 w-3.5 text-emerald-600" /> Activate
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(deal)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-900 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs">
          <form
            onSubmit={handleSave}
            className="bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 shadow-xl max-w-lg w-full p-6 space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                {editingDeal ? 'Edit Special Deal' : 'Create Special Deal'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-stone-400 hover:text-stone-600">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                Deal Title
              </label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Chocolate Truffle Combo — 25% Off"
                className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                Description
              </label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Describe what items qualify for this offer..."
                className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                Deal Image (Upload or URL)
              </label>
              <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
                {imagePreview ? (
                  <img
                    src={imagePreview}
                    alt="Deal preview"
                    className="h-16 w-24 rounded-lg object-cover border border-stone-200 dark:border-stone-700 shrink-0"
                  />
                ) : null}
                <div className="flex-1 w-full space-y-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800">
                    <ImagePlus className="h-3.5 w-3.5 text-amber-600" />
                    <span>{imageFile ? imageFile.name : 'Upload Deal Image'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        setImageFile(file);
                        if (file) {
                          setImagePreview(URL.createObjectURL(file));
                        }
                      }}
                    />
                  </label>
                  <input
                    type="text"
                    value={form.image || ''}
                    onChange={(e) => {
                      setImageFile(null);
                      setForm({ ...form, image: e.target.value });
                      setImagePreview(resolveDealImage(e.target.value));
                    }}
                    placeholder="Or paste image URL (https://...)"
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-1.5 text-xs text-stone-900 dark:text-stone-100"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                  Discount Type
                </label>
                <select
                  value={form.discountType}
                  onChange={(e) => setForm({ ...form, discountType: e.target.value as DealDiscountType })}
                  className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
                >
                  <option value="percentage">Percentage (%)</option>
                  <option value="fixed">Fixed Amount (Rs.)</option>
                  <option value="free_delivery">Free Delivery</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                  Discount Value
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={form.discountType === 'free_delivery'}
                  value={form.discountType === 'free_delivery' ? 0 : form.discountValue}
                  onChange={(e) => setForm({ ...form, discountValue: Number(e.target.value) })}
                  className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2 text-xs text-stone-900 dark:text-stone-100 disabled:opacity-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                  Promo Code
                </label>
                <input
                  type="text"
                  value={form.promoCode}
                  onChange={(e) => setForm({ ...form, promoCode: e.target.value.toUpperCase() })}
                  placeholder="BAKE20"
                  className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2 text-xs font-mono uppercase text-stone-900 dark:text-stone-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                  Category
                </label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                  Min Order (Rs.)
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.minOrderAmount}
                  onChange={(e) => setForm({ ...form, minOrderAmount: Number(e.target.value) })}
                  className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                  Expires On (optional)
                </label>
                <input
                  type="date"
                  value={form.expiresAt || ''}
                  onChange={(e) => setForm({ ...form, expiresAt: e.target.value || null })}
                  className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                className="rounded border-stone-300"
              />
              Active immediately in customer App
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-lg text-xs font-medium text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-4 py-2 rounded-lg bg-amber-600 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {isSaving ? 'Saving...' : editingDeal ? 'Save Changes' : 'Publish Deal'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title={`Delete deal "${deleteTarget?.title}"?`}
        message="This removes the deal from the Admin Panel and the Customer App."
        confirmLabel="Delete Deal"
        variant="danger"
        isLoading={Boolean(deleteTarget && busyId === deleteTarget._id)}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
