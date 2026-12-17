import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Calendar,
  Edit2,
  ImagePlus,
  Loader2,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  shopOwnerApi,
  type ShopDeal,
  type ShopDealDiscountType,
  type UpsertShopDealInput,
} from '../api/shopOwnerApi';
import { PortalLayout } from '../components/PortalLayout';

const CATEGORIES = ['All', 'Cakes', 'Pastries', 'Cookies', 'Breads', 'Keto'];
const API_ORIGIN = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

function resolveDealImage(src?: string) {
  if (!src) return '';
  return src.startsWith('/') ? `${API_ORIGIN}${src}` : src;
}

const emptyForm = (): UpsertShopDealInput => ({
  title: '',
  description: '',
  promoCode: '',
  discountType: 'percentage',
  discountValue: 15,
  minOrderAmount: 0,
  category: 'All',
  image: '',
  expiresAt: null,
  isActive: true,
});

export function DealsPage() {
  const [deals, setDeals] = useState<ShopDeal[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingDeal, setEditingDeal] = useState<ShopDeal | null>(null);
  const [form, setForm] = useState<UpsertShopDealInput>(emptyForm());
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const loadDeals = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      setDeals(await shopOwnerApi.getDeals());
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load shop deals.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDeals();
  }, [loadDeals]);

  const openCreate = () => {
    setEditingDeal(null);
    setForm(emptyForm());
    setImageFile(null);
    setImagePreview('');
    setModalOpen(true);
  };

  const openEdit = (deal: ShopDeal) => {
    setEditingDeal(deal);
    setForm({
      title: deal.title,
      description: deal.description || '',
      promoCode: deal.promoCode || '',
      discountType: deal.discountType,
      discountValue: deal.discountValue,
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

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (form.title.trim().length < 3) {
      setError('Deal title must be at least 3 characters.');
      return;
    }

    setIsSaving(true);
    setError('');
    try {
      const cleanTitle = form.title.trim();
      const cleanDesc = form.description.trim();
      const cleanCode = form.promoCode.trim().toUpperCase();
      const cleanValue = form.discountType === 'free_delivery' ? 0 : Number(form.discountValue || 0);
      const cleanMin = Number(form.minOrderAmount || 0);
      const cleanExpires = form.expiresAt ? new Date(`${form.expiresAt}T23:59:59.000Z`).toISOString() : '';

      let body: UpsertShopDealInput | FormData;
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
        await shopOwnerApi.updateDeal(editingDeal._id, body);
      } else {
        await shopOwnerApi.createDeal(body);
      }
      setModalOpen(false);
      await loadDeals();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save deal.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggle = async (dealId: string) => {
    setBusyId(dealId);
    try {
      const updated = await shopOwnerApi.toggleDeal(dealId);
      setDeals((prev) => prev.map((d) => (d._id === dealId ? updated : d)));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update deal.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (deal: ShopDeal) => {
    if (!window.confirm(`Delete special deal "${deal.title}"?`)) return;
    setBusyId(deal._id);
    try {
      await shopOwnerApi.deleteDeal(deal._id);
      setDeals((prev) => prev.filter((d) => d._id !== deal._id));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to delete deal.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <PortalLayout>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-stone-900">
              Special Deals & Offers
            </h1>
            <p className="mt-1 text-xs text-stone-500">
              Create special offers with an image — active deals appear in the Customer App Home slider below Featured Items and in Offers & Deals.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadDeals()}
              disabled={isLoading}
              className="inline-flex items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-amber-600 to-orange-500 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:from-amber-700 hover:to-orange-600"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Special Deal
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="overflow-hidden rounded-xl border border-stone-200 bg-white divide-y divide-stone-100 shadow-sm">
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-xs text-stone-500">
              <Loader2 className="h-4 w-4 animate-spin text-amber-600" /> Loading your shop deals...
            </div>
          ) : deals.length === 0 ? (
            <div className="p-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
                <Tag className="h-5 w-5" />
              </div>
              <h2 className="mt-3 text-sm font-semibold text-stone-900">No special deals created yet</h2>
              <p className="mt-1 text-xs text-stone-500">
                Create your first special offer with an image so customers see it in the Home screen slider and Offers & Deals.
              </p>
            </div>
          ) : (
            deals.map((deal) => {
              const imgSrc = resolveDealImage(deal.image);
              return (
                <article key={deal._id} className="p-4 sm:p-5">
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                    <div className="flex items-start gap-3.5">
                      {imgSrc ? (
                        <img
                          src={imgSrc}
                          alt=""
                          className="h-16 w-16 shrink-0 rounded-xl object-cover border border-stone-200"
                        />
                      ) : (
                        <div className="h-16 w-16 shrink-0 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center">
                          <Tag className="h-6 w-6" />
                        </div>
                      )}
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] font-bold text-purple-800">
                            <Tag className="h-3 w-3" /> {deal.badgeText}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              deal.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-stone-100 text-stone-500'
                            }`}
                          >
                            {deal.isActive ? 'Active' : 'Paused'}
                          </span>
                        </div>
                        <h3 className="text-sm font-semibold text-stone-900">{deal.title}</h3>
                        {deal.description && (
                          <p className="text-xs text-stone-600">{deal.description}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-stone-500">
                          {deal.promoCode && (
                            <span>
                              Code: <strong className="font-mono text-purple-700">{deal.promoCode}</strong>
                            </span>
                          )}
                          <span>Category: {deal.category || 'All'}</span>
                          {deal.minOrderAmount > 0 && <span>Min order: Rs. {deal.minOrderAmount}</span>}
                          {deal.expiresAt && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3" /> Ends {new Date(deal.expiresAt).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {busyId === deal._id ? (
                        <Loader2 className="h-4 w-4 animate-spin text-stone-500" />
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => openEdit(deal)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                          >
                            <Edit2 className="h-3.5 w-3.5" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggle(deal._id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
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
                            onClick={() => void handleDelete(deal)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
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
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSave}
            className="max-h-[92vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-xl border border-stone-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-stone-900">
                {editingDeal ? 'Edit Special Deal' : 'Create Special Deal'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-stone-400 hover:text-stone-600">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Deal Title</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Fresh Fudge Cake — 20% Off"
                className="w-full rounded-lg border border-stone-200 px-3 py-2 text-xs text-stone-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Description</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Describe this special offer for customers..."
                className="w-full rounded-lg border border-stone-200 px-3 py-2 text-xs text-stone-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">
                Deal Image (Upload or URL)
              </label>
              <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
                {imagePreview ? (
                  <img
                    src={imagePreview}
                    alt="Deal preview"
                    className="h-16 w-24 shrink-0 rounded-lg border border-stone-200 object-cover"
                  />
                ) : null}
                <div className="w-full flex-1 space-y-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50">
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
                    className="w-full rounded-lg border border-stone-200 px-3 py-1.5 text-xs text-stone-900"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">Discount Type</label>
                <select
                  value={form.discountType}
                  onChange={(e) => setForm({ ...form, discountType: e.target.value as ShopDealDiscountType })}
                  className="w-full rounded-lg border border-stone-200 px-3 py-2 text-xs text-stone-900"
                >
                  <option value="percentage">Percentage (%)</option>
                  <option value="fixed">Fixed Amount (Rs.)</option>
                  <option value="free_delivery">Free Delivery</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">Discount Value</label>
                <input
                  type="number"
                  min={0}
                  disabled={form.discountType === 'free_delivery'}
                  value={form.discountType === 'free_delivery' ? 0 : form.discountValue}
                  onChange={(e) => setForm({ ...form, discountValue: Number(e.target.value) })}
                  className="w-full rounded-lg border border-stone-200 px-3 py-2 text-xs text-stone-900 disabled:opacity-50"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">Promo Code</label>
                <input
                  type="text"
                  value={form.promoCode}
                  onChange={(e) => setForm({ ...form, promoCode: e.target.value.toUpperCase() })}
                  placeholder="BAKE15"
                  className="w-full rounded-lg border border-stone-200 px-3 py-2 text-xs font-mono uppercase text-stone-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">Category</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full rounded-lg border border-stone-200 px-3 py-2 text-xs text-stone-900"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">Min Order (Rs.)</label>
                <input
                  type="number"
                  min={0}
                  value={form.minOrderAmount}
                  onChange={(e) => setForm({ ...form, minOrderAmount: Number(e.target.value) })}
                  className="w-full rounded-lg border border-stone-200 px-3 py-2 text-xs text-stone-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">Expires On</label>
                <input
                  type="date"
                  value={form.expiresAt || ''}
                  onChange={(e) => setForm({ ...form, expiresAt: e.target.value || null })}
                  className="w-full rounded-lg border border-stone-200 px-3 py-2 text-xs text-stone-900"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-stone-700">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                className="rounded border-stone-300"
              />
              Show this offer on Home screen & Offers & Deals right away
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg px-4 py-2 text-xs font-medium text-stone-600 hover:bg-stone-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {isSaving ? 'Saving...' : editingDeal ? 'Save Changes' : 'Publish Deal'}
              </button>
            </div>
          </form>
        </div>
      )}
    </PortalLayout>
  );
}
