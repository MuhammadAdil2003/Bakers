import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Package,
  Pencil,
  Plus,
  Search,
  ShoppingBasket,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import { shopOwnerApi, type ShopProduct } from '../api/shopOwnerApi';
import { OwnerProductForm } from '../components/OwnerProductForm';
import { PortalLayout } from '../components/PortalLayout';

const apiOrigin = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

function imageUrl(path: string) {
  return path.startsWith('http') ? path : `${apiOrigin}${path}`;
}

export function ProductsPage() {
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [editingProduct, setEditingProduct] = useState<ShopProduct | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [deleteCandidate, setDeleteCandidate] = useState<ShopProduct | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadProducts = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      setProducts(await shopOwnerApi.getProducts());
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load your products.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const visibleProducts = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return normalizedSearch
      ? products.filter((product) =>
          `${product.name} ${product.category} ${product.description}`.toLowerCase().includes(normalizedSearch)
        )
      : products;
  }, [products, search]);

  const lowStockCount = products.filter((product) => product.stock > 0 && product.stock <= 5).length;
  const hiddenCount = products.filter((product) => product.isHidden).length;

  const toggleHidden = async (product: ShopProduct) => {
    setMessage('');
    try {
      const updated = await shopOwnerApi.setProductHidden(product._id, !product.isHidden);
      setProducts((current) => current.map((item) => item._id === updated._id ? updated : item));
      setMessage(updated.isHidden ? 'Product hidden from the shop.' : 'Product is visible in the shop.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update product visibility.');
    }
  };

  const deleteProduct = async () => {
    if (!deleteCandidate) return;
    setIsDeleting(true);
    setError('');
    try {
      await shopOwnerApi.deleteProduct(deleteCandidate._id);
      setProducts((current) => current.filter((product) => product._id !== deleteCandidate._id));
      setDeleteCandidate(null);
      setMessage('Product deleted.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to delete product.');
    } finally {
      setIsDeleting(false);
    }
  };

  const closeForm = () => {
    setIsCreating(false);
    setEditingProduct(null);
  };

  return (
    <PortalLayout>
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-stone-950 via-stone-900 to-amber-950 px-5 py-6 text-white shadow-lg shadow-stone-900/10 sm:px-7">
          <div className="pointer-events-none absolute -right-10 -top-20 h-56 w-56 rounded-full border-[28px] border-amber-400/10" />
          <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300">Shop inventory</p>
              <h1 className="mt-2 text-xl font-bold tracking-tight sm:text-2xl">Products & pricing</h1>
              <p className="mt-1 max-w-xl text-xs leading-relaxed text-stone-300">Create your catalogue, set prices and discounts, and keep stock up to date.</p>
            </div>
            <button type="button" onClick={() => { setEditingProduct(null); setIsCreating(true); }} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-amber-400 px-4 py-2.5 text-xs font-bold text-stone-950 shadow-sm transition hover:bg-amber-300">
              <Plus className="h-4 w-4" /> Add product
            </button>
          </div>
        </section>

        <section className="grid gap-3 sm:grid-cols-3">
          <StatCard icon={Package} label="Products" value={products.length} detail="Products in your catalogue" />
          <StatCard icon={ShoppingBasket} label="Low stock" value={lowStockCount} detail="Five or fewer items remaining" />
          <StatCard icon={EyeOff} label="Hidden" value={hiddenCount} detail="Not visible in the shop" />
        </section>

        {(error || message) && (
          <div role={error ? 'alert' : 'status'} className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs ${error ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
            {error && <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
            <span>{error || message}</span>
          </div>
        )}

        <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-stone-100 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-bold text-stone-900">Your products</h2>
              <p className="mt-0.5 text-[11px] text-stone-500">Only products belonging to your shop are shown here.</p>
            </div>
            <label className="relative block w-full sm:max-w-xs">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search products..." className="w-full rounded-lg border border-stone-200 bg-stone-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100" />
            </label>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-xs text-stone-500">
              <Loader2 className="h-4 w-4 animate-spin text-amber-600" /> Loading products...
            </div>
          ) : error && products.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-xs text-stone-600">{error}</p>
              <button type="button" onClick={loadProducts} className="mt-3 text-xs font-semibold text-amber-800 hover:underline">Try again</button>
            </div>
          ) : visibleProducts.length === 0 ? (
            <div className="px-5 py-14 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700"><Package className="h-5 w-5" /></div>
              <h3 className="mt-3 text-sm font-bold text-stone-900">{search ? 'No matching products' : 'Your catalogue is ready for its first product'}</h3>
              <p className="mx-auto mt-1 max-w-sm text-xs text-stone-500">{search ? 'Try another search term.' : 'Add a product with photos, pricing, and stock to start building your shop.'}</p>
              {!search && <button type="button" onClick={() => setIsCreating(true)} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800"><Plus className="h-3.5 w-3.5" /> Add your first product</button>}
            </div>
          ) : (
            <div className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3">
              {visibleProducts.map((product) => (
                <article key={product._id} className={`overflow-hidden rounded-xl border bg-white transition hover:-translate-y-0.5 hover:shadow-md ${product.isHidden ? 'border-stone-200 opacity-80' : 'border-stone-200'}`}>
                  <div className="relative aspect-[4/3] bg-stone-100">
                    {product.image && <img src={imageUrl(product.image)} alt={product.name} className="h-full w-full object-cover" />}
                    <span className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-[10px] font-semibold shadow-sm ${product.isHidden ? 'bg-stone-900/80 text-white' : 'bg-white/95 text-emerald-800'}`}>
                      {product.isHidden ? 'Hidden' : product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}
                    </span>
                    {product.discount > 0 && <span className="absolute right-3 top-3 rounded-full bg-rose-600 px-2.5 py-1 text-[10px] font-bold text-white">{product.discount}% off</span>}
                    <div className="absolute bottom-3 right-3 flex gap-1">
                      <button type="button" onClick={() => { setEditingProduct(product); setIsCreating(false); }} aria-label={`Edit ${product.name}`} className="rounded-lg bg-white/95 p-2 text-stone-700 shadow-sm hover:bg-white"><Pencil className="h-3.5 w-3.5" /></button>
                      <button type="button" onClick={() => void toggleHidden(product)} aria-label={product.isHidden ? `Show ${product.name}` : `Hide ${product.name}`} className="rounded-lg bg-white/95 p-2 text-stone-700 shadow-sm hover:bg-white">{product.isHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}</button>
                      <button type="button" onClick={() => setDeleteCandidate(product)} aria-label={`Delete ${product.name}`} className="rounded-lg bg-white/95 p-2 text-rose-600 shadow-sm hover:bg-white"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-800">{product.category}</p>
                        <h3 className="mt-1 truncate text-sm font-bold text-stone-900">{product.name || product.title}</h3>
                      </div>
                      <Sparkles className="mt-1 h-4 w-4 shrink-0 text-amber-500" />
                    </div>
                    {product.description && <p className="mt-2 line-clamp-2 min-h-8 text-[11px] leading-relaxed text-stone-500">{product.description}</p>}
                    <div className="mt-4 flex items-end justify-between border-t border-stone-100 pt-3">
                      <div>
                        <p className="text-[10px] text-stone-500">Price</p>
                        {product.discount > 0 && <p className="text-[10px] text-stone-400 line-through">Rs. {product.price.toFixed(2)}</p>}
                        <p className="font-mono text-sm font-bold text-stone-900">
                          Rs. {(product.price * (1 - product.discount / 100)).toFixed(2)}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-md bg-stone-50 px-2 py-1 text-[10px] text-stone-500"><Tag className="h-3 w-3" />{product.discount}% discount</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {(isCreating || editingProduct) && (
        <OwnerProductForm
          key={editingProduct?._id || 'new-product'}
          product={editingProduct}
          onClose={closeForm}
          onSaved={loadProducts}
        />
      )}

      {deleteCandidate && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-stone-950/60 p-4">
          <section role="alertdialog" aria-modal="true" className="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600"><Trash2 className="h-4 w-4" /></div>
            <h2 className="mt-4 text-sm font-bold text-stone-900">Delete this product?</h2>
            <p className="mt-1 text-xs leading-relaxed text-stone-500">“{deleteCandidate.name}” will be removed from your shop catalogue.</p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" disabled={isDeleting} onClick={() => setDeleteCandidate(null)} className="rounded-lg border border-stone-200 px-3 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-50">Cancel</button>
              <button type="button" disabled={isDeleting} onClick={() => void deleteProduct()} className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60">
                {isDeleting && <Loader2 className="h-3 w-3 animate-spin" />} Delete product
              </button>
            </div>
          </section>
        </div>
      )}
    </PortalLayout>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: typeof Package;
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
