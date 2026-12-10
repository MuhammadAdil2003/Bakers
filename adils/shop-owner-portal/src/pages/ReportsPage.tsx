import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, BarChart3, Loader2, RefreshCw, TrendingUp } from 'lucide-react';
import { shopOwnerApi, type ShopOwnerReport } from '../api/shopOwnerApi';
import { PortalLayout } from '../components/PortalLayout';

function localDate(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function money(value: number) {
  return `Rs. ${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function ReportsPage() {
  const [dates, setDates] = useState(() => {
    const to = localDate(new Date());
    const date = new Date();
    date.setDate(date.getDate() - 29);
    return { from: localDate(date), to };
  });
  const [appliedDates, setAppliedDates] = useState(dates);
  const [report, setReport] = useState<ShopOwnerReport | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const loadReport = useCallback(async (start: string, end: string) => {
    setIsLoading(true);
    setError('');
    try {
      setReport(await shopOwnerApi.getReports(start, end));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load sales report.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReport(appliedDates.from, appliedDates.to);
  }, [appliedDates, loadReport]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (dates.from > dates.to) {
      setError('Start date must be on or before end date.');
      return;
    }
    setAppliedDates(dates);
  };

  const highestDailySales = Math.max(1, ...(report?.dailySales.map((day) => day.sales) || []));

  return (
    <PortalLayout>
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-stone-950 via-stone-900 to-amber-950 px-5 py-6 text-white shadow-lg shadow-stone-900/10 sm:px-7">
          <div className="pointer-events-none absolute -right-10 -top-20 h-56 w-56 rounded-full border-[28px] border-amber-400/10" />
          <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300">Shop performance</p>
              <h1 className="mt-2 text-xl font-bold tracking-tight sm:text-2xl">Sales reports</h1>
              <p className="mt-1 text-xs text-stone-300">Sales and best sellers from your shop’s order items.</p>
            </div>
            <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
              <label className="text-[10px] font-medium text-stone-300">
                From
                <input type="date" value={dates.from} max={dates.to} onChange={(event) => setDates((current) => ({ ...current, from: event.target.value }))} className="mt-1 block rounded-lg border border-white/15 bg-white/10 px-2.5 py-2 text-xs text-white outline-none [color-scheme:dark]" required />
              </label>
              <label className="text-[10px] font-medium text-stone-300">
                To
                <input type="date" value={dates.to} min={dates.from} onChange={(event) => setDates((current) => ({ ...current, to: event.target.value }))} className="mt-1 block rounded-lg border border-white/15 bg-white/10 px-2.5 py-2 text-xs text-white outline-none [color-scheme:dark]" required />
              </label>
              <button type="submit" disabled={isLoading} className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-white/15 disabled:opacity-50">
                <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} /> Apply
              </button>
            </form>
          </div>
        </section>

        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="flex-1">{error}</span>
            <button type="button" onClick={() => void loadReport(appliedDates.from, appliedDates.to)} className="font-semibold underline">Retry</button>
          </div>
        )}

        {isLoading && !report ? (
          <div className="flex items-center justify-center gap-2 rounded-xl border border-stone-200 bg-white py-16 text-xs text-stone-500">
            <Loader2 className="h-4 w-4 animate-spin text-amber-600" /> Loading reports...
          </div>
        ) : report && (
          <>
            <section className="grid gap-3 sm:grid-cols-3">
              <SummaryCard icon={TrendingUp} label="Sales" value={money(report.summary.totalSales)} />
              <SummaryCard icon={BarChart3} label="Orders" value={report.summary.totalOrders.toLocaleString()} />
              <SummaryCard icon={BarChart3} label="Items sold" value={report.summary.totalItems.toLocaleString()} />
            </section>

            <div className="grid gap-5 xl:grid-cols-[1.2fr_1fr]">
              <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
                <div className="border-b border-stone-100 p-4">
                  <h2 className="text-sm font-bold text-stone-900">Sales by date</h2>
                  <p className="mt-0.5 text-[11px] text-stone-500">{report.from} to {report.to}</p>
                </div>
                {report.dailySales.length ? (
                  <div className="divide-y divide-stone-100">
                    {report.dailySales.map((day) => (
                      <div key={day.date} className="grid grid-cols-[minmax(90px,1fr)_2fr_auto] items-center gap-3 px-4 py-3">
                        <span className="text-[11px] font-medium text-stone-600">{day.date}</span>
                        <div className="h-2 overflow-hidden rounded-full bg-stone-100">
                          <div className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-500" style={{ width: `${Math.max(3, (day.sales / highestDailySales) * 100)}%` }} />
                        </div>
                        <span className="text-right font-mono text-[11px] font-semibold text-stone-800">{money(day.sales)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="px-5 py-12 text-center text-xs text-stone-500">No completed sales in this date range.</div>
                )}
              </section>

              <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
                <div className="border-b border-stone-100 p-4">
                  <h2 className="text-sm font-bold text-stone-900">Best sellers</h2>
                  <p className="mt-0.5 text-[11px] text-stone-500">Ranked by units sold in this date range.</p>
                </div>
                {report.bestSellers.length ? (
                  <div className="divide-y divide-stone-100">
                    {report.bestSellers.map((product, index) => (
                      <div key={`${product.productId}-${product.title}`} className="flex items-center justify-between gap-3 px-4 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-[10px] font-bold text-amber-800">{index + 1}</span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-stone-800">{product.title}</p>
                            <p className="mt-0.5 text-[10px] text-stone-500">{product.quantity} sold</p>
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] font-semibold text-stone-800">{money(product.sales)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="px-5 py-12 text-center text-xs text-stone-500">No best sellers for this date range.</div>
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </PortalLayout>
  );
}

function SummaryCard({ icon: Icon, label, value }: { icon: typeof TrendingUp; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-stone-500">{label}</p>
          <p className="mt-2 text-lg font-bold tracking-tight text-stone-900">{value}</p>
        </div>
        <span className="rounded-lg bg-amber-100 p-2 text-amber-800"><Icon className="h-4 w-4" /></span>
      </div>
    </div>
  );
}
