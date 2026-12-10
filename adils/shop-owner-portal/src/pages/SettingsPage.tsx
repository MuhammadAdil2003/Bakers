import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, KeyRound, Loader2, LockKeyhole } from 'lucide-react';
import { shopOwnerApi } from '../api/shopOwnerApi';
import { PortalLayout } from '../components/PortalLayout';
import { useShopOwnerAuth } from '../context/ShopOwnerAuthContext';

export function SettingsPage() {
  const { user } = useShopOwnerAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setIsSaving(true);
    try {
      await shopOwnerApi.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMessage('Password changed successfully.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to change password.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <PortalLayout>
      <div className="mx-auto max-w-3xl space-y-6">
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-stone-950 via-stone-900 to-amber-950 px-5 py-6 text-white shadow-lg shadow-stone-900/10 sm:px-7">
          <div className="pointer-events-none absolute -right-10 -top-20 h-56 w-56 rounded-full border-[28px] border-amber-400/10" />
          <div className="relative flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-amber-300"><KeyRound className="h-5 w-5" /></span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300">Account security</p>
              <h1 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">Settings</h1>
              <p className="mt-1 text-xs text-stone-300">Change the password for {user?.email}.</p>
            </div>
          </div>
        </section>

        {(error || message) && (
          <div role={error ? 'alert' : 'status'} className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs ${error ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
            {error ? <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
            <span>{error || message}</span>
          </div>
        )}

        <section className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-start gap-3 border-b border-stone-100 pb-4">
            <span className="rounded-lg bg-amber-50 p-2 text-amber-800"><LockKeyhole className="h-4 w-4" /></span>
            <div>
              <h2 className="text-sm font-bold text-stone-900">Change password</h2>
              <p className="mt-1 text-[11px] text-stone-500">Use your current password to confirm this change. New passwords must be at least 8 characters.</p>
            </div>
          </div>
          <form onSubmit={submit} className="mt-5 space-y-4">
            <PasswordField label="Current password" value={currentPassword} onChange={setCurrentPassword} autoComplete="current-password" />
            <div className="grid gap-4 sm:grid-cols-2">
              <PasswordField label="New password" value={newPassword} onChange={setNewPassword} minLength={8} autoComplete="new-password" />
              <PasswordField label="Confirm new password" value={confirmPassword} onChange={setConfirmPassword} minLength={8} autoComplete="new-password" />
            </div>
            <div className="flex justify-end border-t border-stone-100 pt-4">
              <button type="submit" disabled={isSaving} className="inline-flex items-center gap-2 rounded-lg bg-stone-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-stone-800 disabled:opacity-50">
                {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LockKeyhole className="h-3.5 w-3.5" />}
                Update password
              </button>
            </div>
          </form>
        </section>
      </div>
    </PortalLayout>
  );
}

function PasswordField({
  label,
  value,
  onChange,
  minLength,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  minLength?: number;
  autoComplete: 'current-password' | 'new-password';
}) {
  return (
    <label className="block text-[11px] font-semibold text-stone-600">
      {label}
      <input
        type="password"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        minLength={minLength}
        required
        className="mt-1.5 w-full rounded-lg border border-stone-200 bg-white px-3 py-2.5 text-xs text-stone-800 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
      />
    </label>
  );
}
