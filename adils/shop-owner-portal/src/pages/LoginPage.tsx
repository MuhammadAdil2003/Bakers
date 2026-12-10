import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Loader2, LockKeyhole, Mail } from 'lucide-react';
import { Brand } from '../components/Brand';
import { shopOwnerApi } from '../api/shopOwnerApi';
import { useShopOwnerAuth } from '../context/ShopOwnerAuthContext';

export function LoginPage() {
  const navigate = useNavigate();
  const { setUser } = useShopOwnerAuth();
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    const data = new FormData(event.currentTarget);
    setIsSubmitting(true);
    try {
      const result = await shopOwnerApi.login(String(data.get('email')), String(data.get('password')));
      localStorage.setItem('bakecraft_shop_owner_token', result.token);
      setUser(result.user);
      navigate(result.user.shop.status === 'approved' ? '/dashboard' : '/waiting', { replace: true });
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to sign in.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-stone-100 via-amber-50/60 to-orange-100/40 px-4 py-12">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-8 flex justify-center"><Brand /></div>
        <section className="rounded-2xl border border-stone-200/80 bg-white/95 p-7 shadow-xl shadow-stone-900/10 sm:p-8">
          <h1 className="text-base font-bold text-stone-900">Shop owner sign in</h1>
          <p className="mt-1 text-xs text-stone-500">Sign in to check your application or manage your approved shop.</p>
          {error && <div role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-stone-700">Email</span>
              <span className="relative block">
                <Mail className="absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
                <input name="email" type="email" autoComplete="email" required className={inputClass} placeholder="you@example.com" />
              </span>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-stone-700">Password</span>
              <span className="relative block">
                <LockKeyhole className="absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
                <input name="password" type="password" autoComplete="current-password" required className={inputClass} placeholder="Your password" />
              </span>
            </label>
            <div className="text-right">
              <Link to="/forgot-password" className="text-[11px] font-medium text-amber-800 hover:underline">Forgot password?</Link>
            </div>
            <button type="submit" disabled={isSubmitting} className="flex w-full items-center justify-center gap-2 rounded-lg bg-stone-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-60">
              {isSubmitting ? <><Loader2 className="h-4 w-4 animate-spin" /> Signing in...</> : 'Sign in'}
            </button>
          </form>
          <p className="mt-5 text-center text-xs text-stone-500">
            New to BakeCraft? <Link to="/register" className="font-semibold text-amber-800 hover:underline">Register your shop</Link>
          </p>
        </section>
      </div>
    </main>
  );
}

const inputClass = 'w-full rounded-lg border border-stone-200 bg-white py-2 pl-9 pr-3 text-xs text-stone-900 outline-none placeholder:text-stone-400 focus:border-amber-500 focus:ring-1 focus:ring-amber-500';
