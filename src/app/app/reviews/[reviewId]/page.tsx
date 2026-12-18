import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { formatDate, formatLagosTime, lagosDate } from "@/lib/calendar-date";
import { isUuid } from "@/lib/ids";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { linkClass, panelClass } from "../../goals/styles";
import { getSavedReview } from "../data";
import { reflectionFields, reviewPeriodLabels } from "../model";
import { ReviewDateRange, ReviewMetrics } from "../review-metrics";

export const metadata: Metadata = { title: "Saved review | Kaira OS" };
export const dynamic = "force-dynamic";

export default async function SavedReviewPage({ params }: PageProps<"/app/reviews/[reviewId]">) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const { reviewId } = await params;
  if (!isUuid(reviewId)) notFound();
  const { data: review, error } = await getSavedReview(supabase, ownerId, reviewId);
  if (!error && !review) notFound();
  const answers = reflectionFields.filter(({ name }) => review?.reflection[name]);

  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-6 py-12">
      <header className="space-y-3">
        <Link className={`${linkClass} text-sm`} href="/app/reviews#saved-reviews">Back to Reviews</Link>
        <h1 className="text-3xl font-semibold tracking-tight">{review ? `${reviewPeriodLabels[review.period_type]} review` : "Saved review"}</h1>
        {review && (
          <>
            <p><ReviewDateRange dates={review} /></p>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              Saved <time dateTime={review.generated_at}>
                {formatDate(lagosDate(new Date(review.generated_at)))} at {formatLagosTime(review.generated_at)}
              </time> · Lagos
            </p>
          </>
        )}
      </header>
      {error || !review ? (
        <p role="alert" className="text-sm">Couldn’t load the saved review. Refresh to try again.</p>
      ) : (
        <>
          <section aria-labelledby="saved-review-metrics" className="space-y-3">
            <h2 id="saved-review-metrics" className="text-xl font-semibold">Saved metrics</h2>
            <ReviewMetrics metrics={review.metrics_snapshot} />
          </section>
          <section aria-labelledby="saved-review-reflection" className={panelClass}>
            <h2 id="saved-review-reflection" className="text-xl font-semibold">Reflection</h2>
            {answers.length ? (
              <dl className="space-y-3">
                {answers.map(({ name, label }) => (
                  <div key={name}>
                    <dt className="text-sm font-medium">{label}</dt>
                    <dd className="mt-1 whitespace-pre-wrap wrap-break-word text-sm">{review.reflection[name]}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-neutral-600 dark:text-neutral-400">No reflection was saved.</p>
            )}
          </section>
        </>
      )}
    </main>
  );
}
