import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isCalendarDate, lagosDate } from "@/lib/calendar-date";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { inputClass, linkClass, panelClass, saveClass } from "../goals/styles";
import { listSavedReviews, previewReview, reviewsPageSize } from "./data";
import { isReviewPeriod, reviewPeriodLabels, type ReviewPeriod } from "./model";
import { ReflectionForm } from "./reflection-form";
import { ReviewDateRange, ReviewMetrics } from "./review-metrics";

export const metadata: Metadata = { title: "Reviews | Kaira OS" };
export const dynamic = "force-dynamic";

function reviewListHref(period: ReviewPeriod, date: string, page: number) {
  return `/app/reviews?${new URLSearchParams({ period, date, page: String(page) })}#saved-reviews`;
}

export default async function ReviewsPage({ searchParams }: PageProps<"/app/reviews">) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const params = await searchParams;
  const period = isReviewPeriod(params.period) ? params.period : "weekly";
  const today = lagosDate();
  const invalidDate = params.date !== undefined && (
    typeof params.date !== "string" || !isCalendarDate(params.date) || params.date > today
  );
  const date = !invalidDate && typeof params.date === "string" ? params.date : today;
  const requestedPage = typeof params.page === "string" ? Number(params.page) : NaN;
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage * reviewsPageSize < 2147483647
    ? requestedPage : 1;
  const [preview, saved] = await Promise.all([
    invalidDate ? null : previewReview(supabase, period, date),
    listSavedReviews(supabase, ownerId, page),
  ]);

  return (
    <main className="mx-auto w-full max-w-3xl space-y-8 px-6 py-12">
      <header className="space-y-3">
        <nav aria-label="Review navigation" className="flex flex-wrap gap-4 text-sm">
          <Link className={linkClass} href="/app">Back to Today</Link>
          <Link className={linkClass} href="/app/progress">Progress</Link>
          <a className={linkClass} href="#saved-reviews">Saved reviews</a>
        </nav>
        <h1 className="text-4xl font-semibold tracking-tight">Reviews</h1>
      </header>

      <form action="/app/reviews" method="get" className={panelClass} aria-label="Choose a review period">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block min-w-0 text-sm font-medium">
            Review type
            <select className={inputClass} name="period" defaultValue={period}>
              {Object.entries(reviewPeriodLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="block min-w-0 text-sm font-medium">
            A date in the week or month
            <input className={inputClass} name="date" type="date" defaultValue={date} min="0001-01-01" max={today} required />
          </label>
        </div>
        <button type="submit" className={`${saveClass} min-h-11`}>View period</button>
      </form>

      <section aria-labelledby="review-preview-heading" className="space-y-4">
        <h2 id="review-preview-heading" className="text-xl font-semibold">{reviewPeriodLabels[period]} review</h2>
        {invalidDate ? (
          <p role="alert" className="text-sm">Choose a valid date on or before today in Lagos.</p>
        ) : preview === null ? (
          <p role="alert" className="text-sm">Couldn’t load the review period. Refresh to try again.</p>
        ) : (
          <>
            <p className="text-sm text-neutral-600 dark:text-neutral-400"><ReviewDateRange dates={preview} /> · Lagos dates</p>
            {preview.saved_id !== null ? (
              <Link className={`${linkClass} inline-flex min-h-11 items-center text-sm`} href={`/app/reviews/${preview.saved_id}`}>
                Open saved review
              </Link>
            ) : (
              <>
                <ReviewMetrics metrics={preview.metrics} />
                <ReflectionForm key={`${period}:${date}`} period={period} date={date} />
              </>
            )}
          </>
        )}
      </section>

      <section id="saved-reviews" aria-labelledby="saved-reviews-heading" className="space-y-4">
        <h2 id="saved-reviews-heading" className="text-xl font-semibold">Saved reviews</h2>
        {saved.error ? (
          <p role="alert" className="text-sm">Couldn’t load saved reviews. Refresh to try again.</p>
        ) : saved.data.length === 0 ? (
          <p className="text-sm text-neutral-600 dark:text-neutral-400">{page === 1 ? "No reviews saved yet." : "No reviews on this page."}</p>
        ) : (
          <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
            {saved.data.slice(0, reviewsPageSize).map((review) => (
              <li key={review.id}>
                <Link className="block min-h-11 space-y-1 px-4 py-3" href={`/app/reviews/${review.id}`} prefetch={false}>
                  <span className={`${linkClass} block font-medium`}>{reviewPeriodLabels[review.period_type]} review</span>
                  <span className="block text-sm text-neutral-600 dark:text-neutral-400"><ReviewDateRange dates={review} /></span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {!saved.error && (page > 1 || saved.data.length > reviewsPageSize) && (
          <nav aria-label="Saved review pages" className="flex flex-wrap gap-4 text-sm">
            {page > 1 && <Link className={linkClass} href={reviewListHref(period, date, page - 1)}>Newer reviews</Link>}
            {saved.data.length > reviewsPageSize && <Link className={linkClass} href={reviewListHref(period, date, page + 1)}>Older reviews</Link>}
          </nav>
        )}
      </section>
    </main>
  );
}
