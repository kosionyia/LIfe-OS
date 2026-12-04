import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signOut } from "@/app/auth-actions";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Today | Kaira OS" };
export const dynamic = "force-dynamic";

export default async function TodayPage({ searchParams }: PageProps<"/app">) {
  const ownerId = await getOwnerId(await createSupabaseServerClient());
  if (!ownerId) redirect("/login");

  const { error } = await searchParams;

  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-12">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-4xl font-semibold tracking-tight">Today</h1>
        <form action={signOut}>
          <button className="rounded-md border border-neutral-300 px-3 py-2 text-sm dark:border-neutral-700" type="submit">
            Sign out
          </button>
        </form>
      </header>
      {error === "sign-out" && (
        <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300">Sign-out failed. Try again.</p>
      )}
      <Link
        className="mt-8 inline-flex rounded-md border border-neutral-300 px-4 py-2.5 text-sm font-medium dark:border-neutral-700"
        href="/app/categories"
      >
        Manage categories
      </Link>
    </main>
  );
}
