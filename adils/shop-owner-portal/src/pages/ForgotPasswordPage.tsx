import { Link } from 'react-router-dom';
import { Brand } from '../components/Brand';

export function ForgotPasswordPage() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-stone-100 via-amber-50/60 to-orange-100/40 px-4 py-12">
      <div className="mx-auto max-w-md">
        <div className="mb-8 flex justify-center"><Brand /></div>
        <section className="rounded-2xl border border-stone-200 bg-white p-7 shadow-xl shadow-stone-900/10">
          <h1 className="text-base font-bold">Password recovery</h1>
          <p className="mt-3 text-xs leading-relaxed text-stone-600">
            Password recovery is not enabled because this backend has no email or SMS delivery service configured. Contact the Main Admin for help; no reset link or code will be issued until a verified delivery channel is set up.
          </p>
          <Link to="/login" className="mt-5 inline-flex rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white">Back to sign in</Link>
        </section>
      </div>
    </main>
  );
}
