import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Loader2, MessageSquareText, RefreshCw, Star } from 'lucide-react';
import { shopOwnerApi, type ShopOwnerReview } from '../api/shopOwnerApi';
import { PortalLayout } from '../components/PortalLayout';

function dateLabel(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value));
}

export function ReviewsPage() {
  const [reviews, setReviews] = useState<ShopOwnerReview[]>([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<{ page: number; limit: number; total: number; totalPages: number } | null>(null);
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadReviews = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const result = await shopOwnerApi.getReviews(page, 20);
      setReviews(result.reviews);
      setPagination(result.pagination);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load reviews.');
    } finally {
      setIsLoading(false);
    }
  }, [page]);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  const submitReply = async (event: FormEvent<HTMLFormElement>, review: ShopOwnerReview) => {
    event.preventDefault();
    const reply = (replies[review.id] ?? review.reply).trim();
    if (!reply) {
      setError('Write a reply before saving.');
      return;
    }
    setSavingId(review.id);
    setError('');
    setMessage('');
    try {
      const updated = await shopOwnerApi.replyToReview(review.id, reply);
      setReviews((current) => current.map((item) => item.id === updated.id ? updated : item));
      setReplies((current) => ({ ...current, [review.id]: updated.reply }));
      setMessage('Your reply has been saved.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save reply.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <PortalLayout>
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-stone-950 via-stone-900 to-amber-950 px-5 py-6 text-white shadow-lg shadow-stone-900/10 sm:px-7">
          <div className="pointer-events-none absolute -right-10 -top-20 h-56 w-56 rounded-full border-[28px] border-amber-400/10" />
          <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300">Customer feedback</p>
              <h1 className="mt-2 text-xl font-bold tracking-tight sm:text-2xl">Product reviews</h1>
              <p className="mt-1 text-xs text-stone-300">Read feedback and reply to reviews for your shop’s products.</p>
            </div>
            <button type="button" onClick={() => void loadReviews()} disabled={isLoading} className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/15 disabled:opacity-50">
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        </section>

        {(error || message) && (
          <div role={error ? 'alert' : 'status'} className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs ${error ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
            {error ? <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
            <span>{error || message}</span>
          </div>
        )}

        <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
            <div>
              <h2 className="text-sm font-bold text-stone-900">Your product reviews</h2>
              <p className="mt-0.5 text-[11px] text-stone-500">{pagination?.total ?? 0} reviews</p>
            </div>
            <MessageSquareText className="h-4 w-4 text-amber-700" />
          </div>
          {isLoading && !reviews.length ? (
            <div className="flex items-center justify-center gap-2 py-16 text-xs text-stone-500"><Loader2 className="h-4 w-4 animate-spin text-amber-600" /> Loading reviews...</div>
          ) : error && !reviews.length ? (
            <div className="px-5 py-12 text-center text-xs text-rose-700">{error}</div>
          ) : reviews.length ? (
            <div className="divide-y divide-stone-100">
              {reviews.map((review) => (
                <article key={review.id} className="space-y-4 p-4 sm:p-5">
                  <header className="flex flex-col justify-between gap-3 sm:flex-row">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-stone-900">{review.product.title}</p>
                      <p className="mt-1 text-[10px] text-stone-500">By {review.customer.name} · {dateLabel(review.createdAt)}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1" aria-label={`${review.rating} out of 5 stars`}>
                      {Array.from({ length: 5 }, (_, index) => (
                        <Star key={index} className={`h-3.5 w-3.5 ${index < review.rating ? 'fill-amber-400 text-amber-500' : 'text-stone-200'}`} />
                      ))}
                      {review.isVerifiedPurchase && <span className="ml-1 rounded-full bg-emerald-50 px-2 py-1 text-[9px] font-semibold text-emerald-700">Verified purchase</span>}
                    </div>
                  </header>
                  <p className="whitespace-pre-wrap rounded-lg bg-stone-50 px-3 py-3 text-xs leading-relaxed text-stone-700">{review.comment}</p>
                  <form onSubmit={(event) => void submitReply(event, review)} className="space-y-2">
                    <label className="block text-[10px] font-semibold text-stone-600">Your reply</label>
                    <textarea
                      value={replies[review.id] ?? review.reply}
                      onChange={(event) => setReplies((current) => ({ ...current, [review.id]: event.target.value }))}
                      maxLength={2000}
                      rows={3}
                      placeholder="Thank the customer or respond to their feedback..."
                      className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2.5 text-xs text-stone-800 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                    />
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[10px] text-stone-400">{(replies[review.id] ?? review.reply).length}/2000</span>
                      <button type="submit" disabled={savingId === review.id} className="inline-flex items-center gap-2 rounded-lg bg-stone-900 px-3 py-2 text-[10px] font-semibold text-white transition hover:bg-stone-800 disabled:opacity-50">
                        {savingId === review.id && <Loader2 className="h-3 w-3 animate-spin" />}
                        {review.reply ? 'Update reply' : 'Reply'}
                      </button>
                    </div>
                  </form>
                </article>
              ))}
            </div>
          ) : (
            <div className="px-5 py-14 text-center">
              <MessageSquareText className="mx-auto h-6 w-6 text-stone-300" />
              <h3 className="mt-3 text-sm font-bold text-stone-900">No reviews yet</h3>
              <p className="mt-1 text-xs text-stone-500">Verified customer reviews for your products will appear here.</p>
            </div>
          )}
          {!isLoading && pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-stone-100 px-4 py-3">
              <p className="text-[10px] text-stone-500">Page {pagination.page} of {pagination.totalPages}</p>
              <div className="flex gap-2">
                <button type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)} className="rounded-lg border border-stone-200 px-3 py-1.5 text-[10px] font-semibold text-stone-600 disabled:opacity-40">Previous</button>
                <button type="button" disabled={page >= pagination.totalPages} onClick={() => setPage((current) => current + 1)} className="rounded-lg border border-stone-200 px-3 py-1.5 text-[10px] font-semibold text-stone-600 disabled:opacity-40">Next</button>
              </div>
            </div>
          )}
        </section>
      </div>
    </PortalLayout>
  );
}
