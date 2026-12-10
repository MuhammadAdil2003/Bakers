import { useEffect, useState, type FormEvent, type ChangeEvent } from 'react';
import { ImagePlus, Loader2, Trash2, Upload, X } from 'lucide-react';
import { shopOwnerApi, type ShopProduct } from '../api/shopOwnerApi';

const categories = ['Cakes', 'Pastries', 'Cookies', 'Bread', 'Desserts', 'Other'];
const imageLimit = 8;
const imageSizeLimit = 5 * 1024 * 1024;
const apiOrigin = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

interface OwnerProductFormProps {
  product: ShopProduct | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function OwnerProductForm({ product, onClose, onSaved }: OwnerProductFormProps) {
  const [images, setImages] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setImages(product?.images?.length ? product.images : product?.image ? [product.image] : []);
    setFiles([]);
    setError('');
  }, [product]);

  const handleFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files || []);
    event.target.value = '';
    const invalidType = selected.find(
      (file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
    );
    if (invalidType) {
      setError('Only JPG, PNG, and WebP images are supported.');
      return;
    }
    if (selected.some((file) => file.size > imageSizeLimit)) {
      setError('Each image must be 5 MB or smaller.');
      return;
    }
    if (images.length + files.length + selected.length > imageLimit) {
      setError(`A product can have up to ${imageLimit} images.`);
      return;
    }
    setError('');
    setFiles((current) => [...current, ...selected]);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    const data = new FormData(event.currentTarget);
    if (images.length + files.length === 0) {
      setError('Add at least one product image.');
      return;
    }

    data.set('imageUrls', JSON.stringify(images));
    files.forEach((file) => data.append('images', file));
    setIsSaving(true);
    try {
      if (product) {
        await shopOwnerApi.updateProduct(product._id, data);
      } else {
        await shopOwnerApi.createProduct(data);
      }
      await onSaved();
      onClose();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save product.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-stone-950/60 p-4 backdrop-blur-sm">
      <section role="dialog" aria-modal="true" aria-labelledby="product-form-title" className="my-6 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl">
        <header className="flex items-start justify-between border-b border-stone-100 px-5 py-4 sm:px-6">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-700">Product catalogue</p>
            <h2 id="product-form-title" className="mt-1 text-base font-bold text-stone-900">
              {product ? 'Edit product' : 'Add a new product'}
            </h2>
            <p className="mt-1 text-xs text-stone-500">Set your product details, pricing, stock, and gallery.</p>
          </div>
          <button type="button" onClick={onClose} disabled={isSaving} aria-label="Close form" className="rounded-lg p-2 text-stone-400 hover:bg-stone-100 hover:text-stone-800">
            <X className="h-4 w-4" />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
          {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">{error}</p>}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-stone-700" htmlFor="owner-product-name">Product name</label>
            <input id="owner-product-name" name="name" required minLength={2} maxLength={120} defaultValue={product?.name || product?.title || ''} placeholder="e.g. Chocolate celebration cake" className={inputClass} />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-stone-700" htmlFor="owner-product-description">Description</label>
            <textarea id="owner-product-description" name="description" rows={3} maxLength={2000} defaultValue={product?.description || ''} placeholder="Describe the ingredients, size, and what makes it special." className={inputClass} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-stone-700" htmlFor="owner-product-category">Category</label>
              <select id="owner-product-category" name="category" required defaultValue={product?.category || categories[0]} className={inputClass}>
                {categories.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-stone-700" htmlFor="owner-product-stock">Stock quantity</label>
              <input id="owner-product-stock" name="stock" type="number" min="0" step="1" required defaultValue={product?.stock ?? 0} className={inputClass} />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-stone-700" htmlFor="owner-product-price">Price (Rs.)</label>
              <input id="owner-product-price" name="price" type="number" min="0" step="0.01" required defaultValue={product?.price ?? ''} placeholder="0.00" className={inputClass} />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-stone-700" htmlFor="owner-product-discount">Discount (%)</label>
              <input id="owner-product-discount" name="discount" type="number" min="0" max="100" step="0.5" defaultValue={product?.discount ?? 0} className={inputClass} />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <label className="text-xs font-semibold text-stone-700">Product images</label>
              <span className="text-[10px] text-stone-500">{images.length + files.length}/{imageLimit} · JPG, PNG, WebP · 5 MB each</span>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {images.map((image) => (
                <div key={image} className="group relative aspect-square overflow-hidden rounded-lg border border-stone-200 bg-stone-100">
                  <img src={image.startsWith('http') ? image : `${apiOrigin}${image}`} alt="Product" className="h-full w-full object-cover" />
                  <button type="button" onClick={() => setImages((current) => current.filter((entry) => entry !== image))} aria-label="Remove image" className="absolute right-1 top-1 rounded-md bg-stone-950/70 p-1 text-white opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
              {files.map((file, index) => (
                <div key={`${file.name}-${index}`} className="relative flex aspect-square flex-col justify-end overflow-hidden rounded-lg border border-amber-200 bg-amber-50 p-2 text-[10px] text-amber-900">
                  <ImagePlus className="mb-auto h-5 w-5 text-amber-700" />
                  <span className="line-clamp-2 break-all">{file.name}</span>
                  <button type="button" onClick={() => setFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))} aria-label={`Remove ${file.name}`} className="absolute right-1 top-1 rounded-md bg-white p-1 text-stone-600 shadow-sm">
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
              {images.length + files.length < imageLimit && (
                <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-stone-300 bg-stone-50 text-stone-500 transition hover:border-amber-400 hover:bg-amber-50">
                  <Upload className="h-5 w-5" />
                  <span className="mt-2 text-[10px] font-semibold">Add images</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={handleFiles} className="sr-only" />
                </label>
              )}
            </div>
          </div>

          <footer className="flex justify-end gap-2 border-t border-stone-100 pt-4">
            <button type="button" onClick={onClose} disabled={isSaving} className="rounded-lg border border-stone-200 px-4 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-50">Cancel</button>
            <button type="submit" disabled={isSaving} className="inline-flex items-center gap-2 rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-stone-800 disabled:opacity-60">
              {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {isSaving ? 'Saving...' : product ? 'Save changes' : 'Create product'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

const inputClass = 'w-full rounded-lg border border-stone-200 bg-white px-3 py-2.5 text-xs text-stone-900 outline-none placeholder:text-stone-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-100';
