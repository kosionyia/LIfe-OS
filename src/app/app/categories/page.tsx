import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createCategory } from "./actions";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Categories | Kaira OS" };
export const dynamic = "force-dynamic";

const feedback = new Map([
  ["saved", "Category saved."],
  ["duplicate", "A category with that name already exists."],
  ["invalid", "Enter a category name between 1 and 80 characters."],
  ["failed", "Couldn’t save the category. Try again."],
]);

export default async function CategoriesPage({ searchParams }: PageProps<"/app/categories">) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const { status } = await searchParams;
  const message = typeof status === "string" ? feedback.get(status) : undefined;
  const { data: categories, error } = await supabase
    .from("categories")
    .select("id, name")
    .eq("owner_id", ownerId)
    .order("name");

  return (
    <main className="mx-auto w-full max-w-3xl space-y-8 px-6 py-12">
      <header className="space-y-3">
        <Link className="text-sm text-neutral-600 underline underline-offset-4 dark:text-neutral-400" href="/app">
          Back to Today
        </Link>
        <h1 className="text-4xl font-semibold tracking-tight">Categories</h1>
      </header>

      <form action={createCategory} className="space-y-4 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
        <label htmlFor="category-name" className="block text-sm font-medium">Category name</label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            className="min-w-0 flex-1 rounded-md border border-neutral-300 bg-transparent px-3 py-2 dark:border-neutral-700"
            id="category-name"
            name="name"
            type="text"
            maxLength={80}
            required
          />
          <button type="submit" className="rounded-md bg-neutral-900 px-4 py-2.5 font-medium text-white dark:bg-neutral-100 dark:text-neutral-950">
            Save category
          </button>
        </div>
        {message && (
          <p role={status === "saved" ? "status" : "alert"} className="text-sm">
            {message}
          </p>
        )}
      </form>

      {error ? (
        <p role="alert" className="text-sm">Couldn’t load categories. Refresh to try again.</p>
      ) : categories?.length ? (
        <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
          {categories.map(({ id, name }) => <li className="wrap-break-word px-4 py-3" key={id}>{name}</li>)}
        </ul>
      ) : (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">Your categories will appear here after you save them.</p>
      )}
    </main>
  );
}
