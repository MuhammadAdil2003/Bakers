import { useState, type FormEvent, type InputHTMLAttributes } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ImagePlus, Loader2, Store } from 'lucide-react';
import { Brand } from '../components/Brand';
import { shopOwnerApi } from '../api/shopOwnerApi';
import { useShopOwnerAuth } from '../context/ShopOwnerAuthContext';

export function RegisterPage() {
  const navigate = useNavigate();
  const { setUser } = useShopOwnerAuth();
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    const form = event.currentTarget;
    const data = new FormData(form);
    const logo = data.get('logo');

    if (logo instanceof File && logo.size > 5 * 1024 * 1024) {
      setError('Logo must be 5 MB or smaller.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await shopOwnerApi.register(data);
      localStorage.setItem('bakecraft_shop_owner_token', result.token);
      setUser(result.user);
      navigate('/waiting', { replace: true });
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Registration failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-stone-100 via-amber-50/60 to-orange-100/40 px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex justify-center"><Brand /></div>
        <section className="rounded-2xl border border-stone-200/80 bg-white/95 p-6 shadow-xl shadow-stone-900/10 sm:p-8">
          <div className="mb-6 flex items-start gap-3 border-b border-stone-100 pb-5">
            <div className="rounded-lg bg-amber-50 p-2 text-amber-700"><Store className="h-5 w-5" /></div>
            <div>
              <h1 className="text-lg font-bold">Create your shop owner account</h1>
              <p className="mt-1 text-xs text-stone-500">Your shop will be reviewed by the Main Admin before portal access is approved.</p>
            </div>
          </div>

          {error && <div role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}

          <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
            <Field label="Owner name" name="name" autoComplete="name" required />
            <Field label="Email" name="email" type="email" autoComplete="email" required />
            <Field label="Password" name="password" type="password" autoComplete="new-password" minLength={8} required />
            <Field label="Phone" name="phone" type="tel" autoComplete="tel" required />
            <Field label="Shop name" name="shopName" required />
            <Field label="Shop address" name="address" required />
            <label className="sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold text-stone-700">Description</span>
              <textarea name="description" rows={3} maxLength={1000} className={inputClass} placeholder="Tell customers and admins about your shop." />
            </label>
            <label className="sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold text-stone-700">Shop logo (JPG, PNG, or WebP; up to 5 MB)</span>
              <span className="flex items-center gap-2 rounded-lg border border-dashed border-stone-300 bg-stone-50 px-3 py-3 text-xs text-stone-500">
                <ImagePlus className="h-4 w-4" />
                <input name="logo" type="file" accept="image/jpeg,image/png,image/webp" className="min-w-0 flex-1 text-xs file:mr-3 file:rounded-md file:border-0 file:bg-amber-100 file:px-3 file:py-1.5 file:font-semibold file:text-amber-900" />
              </span>
            </label>
            <button type="submit" disabled={isSubmitting} className="sm:col-span-2 mt-1 flex items-center justify-center gap-2 rounded-lg bg-stone-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-60">
              {isSubmitting ? <><Loader2 className="h-4 w-4 animate-spin" /> Submitting request...</> : 'Submit shop request'}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-stone-500">
            Already registered? <Link to="/login" className="font-semibold text-amber-800 hover:underline">Sign in</Link>
          </p>
        </section>
      </div>
    </main>
  );
}

const inputClass = 'w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-stone-900 outline-none placeholder:text-stone-400 focus:border-amber-500 focus:ring-1 focus:ring-amber-500';

function Field({
  label,
  name,
  type = 'text',
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; name: string }) {
  return (
    <label>
      <span className="mb-1 block text-xs font-semibold text-stone-700">{label}</span>
      <input name={name} type={type} className={inputClass} {...props} />
    </label>
  );
}
