import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Clock3, Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import { shopOwnerApi, type ShopOwnerWarning } from '../api/shopOwnerApi';
import { useShopOwnerAuth } from '../context/ShopOwnerAuthContext';
import { Brand } from '../components/Brand';

const statusContent = {
  pending: {
    title: 'Your shop is under review',
    description: 'The Main Admin will review your application. You can sign in again later to check for updates.',
    icon: Clock3,
    color: 'amber',
  },
  rejected: {
    title: 'Your application was not approved',
    description: 'Review the reason below and contact the Main Admin if you need more information.',
    icon: AlertCircle,
    color: 'rose',
  },
  suspended: {
    title: 'Your shop account is suspended',
    description: 'Shop management is unavailable. Please contact the Main Admin for assistance.',
    icon: AlertCircle,
    color: 'rose',
  },
  approved: {
    title: 'Your shop is approved',
    description: 'Your owner account is ready. Manage products, orders, reports, and shop settings from the portal.',
    icon: CheckCircle2,
    color: 'emerald',
  },
} as const;

export function WaitingPage() {
  const { user, setUser, clearSession } = useShopOwnerAuth();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [warnings, setWarnings] = useState<ShopOwnerWarning[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    shopOwnerApi.getProfile()
      .then((profile) => { if (active) setUser(profile); })
      .catch((requestError) => { if (active) setError(requestError instanceof Error ? requestError.message : 'Unable to refresh application status.'); });
    shopOwnerApi.getWarnings()
      .then((list) => { if (active) setWarnings(list); })
      .catch(() => {});
    return () => { active = false; };
  }, [setUser]);

  if (!localStorage.getItem('bakecraft_shop_owner_token') || !user) return <Navigate to="/login" replace />;
  const status = user.shop.status;
  const content = statusContent[status];
  const StatusIcon = content.icon;
  const colorClasses = status === 'approved'
    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
    : status === 'pending'
      ? 'bg-amber-50 text-amber-800 border-amber-200'
      : 'bg-rose-50 text-rose-700 border-rose-200';

  const refresh = async () => {
    setIsRefreshing(true);
    setError('');
    try {
      setUser(await shopOwnerApi.getProfile());
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to refresh application status.');
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-stone-100 via-amber-50/60 to-orange-100/40 px-4 py-12">
      <div className="mx-auto max-w-lg">
        <div className="mb-8 flex justify-center"><Brand /></div>
        <section className="rounded-2xl border border-stone-200 bg-white p-7 shadow-xl shadow-stone-900/10 sm:p-9">
          <div className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border ${colorClasses}`}>
            <StatusIcon className="h-6 w-6" />
          </div>
          <h1 className="mt-5 text-center text-lg font-bold text-stone-900">{content.title}</h1>
          <p className="mt-2 text-center text-xs leading-relaxed text-stone-600">{content.description}</p>
          <div className="mt-6 rounded-lg bg-stone-50 p-4 text-xs">
            <p className="font-semibold text-stone-900">{user.shop.name}</p>
            <p className="mt-1 text-stone-500">{user.email}</p>
            <p className="mt-3 capitalize text-stone-600">Status: <span className="font-semibold">{status}</span></p>
            {status === 'rejected' && user.shop.rejectionReason && (
              <p className="mt-2 rounded-md border border-rose-100 bg-white p-3 text-rose-700">{user.shop.rejectionReason}</p>
            )}
            {status === 'suspended' && user.shop.suspensionReason && (
              <p className="mt-2 rounded-md border border-rose-100 bg-white p-3 text-rose-700">Reason: {user.shop.suspensionReason}</p>
            )}
          </div>
          {warnings.length > 0 && (
            <div className="mt-4 space-y-2">
              {warnings.slice(0, 3).map((w) => (
                <div key={w._id} className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <ShieldAlert className="h-3.5 w-3.5 text-amber-700" />
                    <span>{w.title}</span>
                  </div>
                  <p className="mt-1 text-amber-900">{w.message}</p>
                </div>
              ))}
            </div>
          )}
          {error && <p role="alert" className="mt-4 text-xs text-rose-700">{error}</p>}
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {status === 'approved' && <Link to="/dashboard" className="rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white">Continue</Link>}
            <button type="button" onClick={refresh} disabled={isRefreshing} className="inline-flex items-center gap-2 rounded-lg border border-stone-200 px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50">
              {isRefreshing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Refresh status
            </button>
            <button type="button" onClick={clearSession} className="rounded-lg px-4 py-2 text-xs font-semibold text-stone-500 hover:bg-stone-100">Sign out</button>
          </div>
        </section>
      </div>
    </main>
  );
}
