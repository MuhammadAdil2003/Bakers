import { useEffect, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { AlertCircle, ImagePlus, Loader2, Save, Store } from 'lucide-react';
import { shopOwnerApi } from '../api/shopOwnerApi';
import { PortalLayout } from '../components/PortalLayout';
import { useShopOwnerAuth } from '../context/ShopOwnerAuthContext';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

function imageUrl(path: string) {
  return path.startsWith('http') ? path : `${API_URL}${path}`;
}

export function ShopProfilePage() {
  const { user, setUser } = useShopOwnerAuth();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [shopName, setShopName] = useState(user?.shop.name || '');
  const [address, setAddress] = useState(user?.shop.address || '');
  const [description, setDescription] = useState(user?.shop.description || '');
  const [logo, setLogo] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => () => {
    if (logoPreview.startsWith('blob:')) URL.revokeObjectURL(logoPreview);
  }, [logoPreview]);

  const selectLogo = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] || null;
    setError('');
    setMessage('');
    if (!file) {
      setLogo(null);
      setLogoPreview('');
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setLogo(null);
      setLogoPreview('');
      setError('Choose a JPG, PNG, or WebP image.');
      event.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setLogo(null);
      setLogoPreview('');
      setError('Shop logo must be 5 MB or smaller.');
      event.target.value = '';
      return;
    }
    setLogo(file);
    setLogoPreview(URL.createObjectURL(file));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setError('');
    setMessage('');
    try {
      const data = new FormData();
      data.append('name', name.trim());
      data.append('phone', phone.trim());
      data.append('shopName', shopName.trim());
      data.append('address', address.trim());
      data.append('description', description.trim());
      if (logo) data.append('logo', logo);
      const updated = await shopOwnerApi.updateProfile(data);
      setUser(updated);
      setName(updated.name);
      setPhone(updated.phone);
      setShopName(updated.shop.name);
      setAddress(updated.shop.address);
      setDescription(updated.shop.description);
      setLogo(null);
      setLogoPreview('');
      setMessage('Shop profile saved.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save shop profile.');
    } finally {
      setIsSaving(false);
    }
  };

  const currentLogo = logoPreview || (user?.shop.logo ? imageUrl(user.shop.logo) : '');

  return (
    <PortalLayout>
      <div className="mx-auto max-w-4xl space-y-6">
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-stone-950 via-stone-900 to-amber-950 px-5 py-6 text-white shadow-lg shadow-stone-900/10 sm:px-7">
          <div className="pointer-events-none absolute -right-10 -top-20 h-56 w-56 rounded-full border-[28px] border-amber-400/10" />
          <div className="relative flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-amber-300"><Store className="h-5 w-5" /></span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300">Shop details</p>
              <h1 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">Shop profile</h1>
              <p className="mt-1 text-xs text-stone-300">Keep your shop information up to date.</p>
            </div>
          </div>
        </section>

        {(error || message) && (
          <div role={error ? 'alert' : 'status'} className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs ${error ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
            {error && <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
            <span>{error || message}</span>
          </div>
        )}

        <form onSubmit={submit} className="grid gap-5 lg:grid-cols-[240px_1fr]">
          <section className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-bold text-stone-900">Shop logo</h2>
            <p className="mt-1 text-[11px] leading-relaxed text-stone-500">JPG, PNG, or WebP · maximum 5 MB.</p>
            <div className="mt-5 flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-dashed border-stone-300 bg-stone-50">
              {currentLogo ? (
                <img src={currentLogo} alt={`${shopName || 'Shop'} logo`} className="h-full w-full object-cover" />
              ) : (
                <div className="text-center text-stone-400">
                  <ImagePlus className="mx-auto h-7 w-7" />
                  <p className="mt-2 text-[10px]">No logo uploaded</p>
                </div>
              )}
            </div>
            <label className="mt-4 block cursor-pointer rounded-lg border border-stone-200 px-3 py-2.5 text-center text-xs font-semibold text-stone-700 transition hover:bg-stone-50">
              Choose image
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={selectLogo} className="sr-only" />
            </label>
          </section>

          <section className="space-y-4 rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-bold text-stone-900">Shop information</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Owner name">
                <input value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={80} required className={inputClass} />
              </Field>
              <Field label="Phone">
                <input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} minLength={5} maxLength={30} required className={inputClass} />
              </Field>
              <Field label="Shop name">
                <input value={shopName} onChange={(event) => setShopName(event.target.value)} minLength={2} maxLength={100} required className={inputClass} />
              </Field>
              <Field label="Email">
                <input value={user?.email || ''} disabled className={`${inputClass} cursor-not-allowed bg-stone-100 text-stone-500`} />
              </Field>
              <Field label="Address" className="sm:col-span-2">
                <input value={address} onChange={(event) => setAddress(event.target.value)} minLength={5} maxLength={300} required className={inputClass} />
              </Field>
              <Field label="Description" className="sm:col-span-2">
                <textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={1000} rows={5} className={inputClass} />
              </Field>
            </div>
            <div className="flex justify-end border-t border-stone-100 pt-4">
              <button type="submit" disabled={isSaving} className="inline-flex items-center gap-2 rounded-lg bg-stone-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-stone-800 disabled:opacity-50">
                {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Save profile
              </button>
            </div>
          </section>
        </form>
      </div>
    </PortalLayout>
  );
}

const inputClass = 'w-full rounded-lg border border-stone-200 bg-white px-3 py-2.5 text-xs text-stone-800 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100';

function Field({ label, className = '', children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <label className={`block text-[11px] font-semibold text-stone-600 ${className}`}>
      {label}
      <div className="mt-1.5">{children}</div>
    </label>
  );
}
