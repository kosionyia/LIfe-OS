import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signIn } from "@/app/auth-actions";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Sign in | Kaira OS" };
export const dynamic = "force-dynamic";

const fieldClass = "mt-1 w-full rounded-md border border-neutral-300 bg-transparent px-3 py-2 dark:border-neutral-700";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const supabase = await createSupabaseServerClient();
  if (await getOwnerId(supabase)) redirect("/app");

  const { error } = await searchParams;

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-sm flex-col justify-center gap-6 px-6 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Sign in to Kaira OS</h1>
      {!supabase ? (
        <p role="status">Sign-in is unavailable until Supabase is configured.</p>
      ) : (
        <form action={signIn} className="grid gap-4">
          {error === "credentials" && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-300">
              Sign-in failed. Check the email and password for your owner account.
            </p>
          )}
          <label className="text-sm font-medium" htmlFor="email">
            Email
            <input className={fieldClass} id="email" name="email" type="email" autoComplete="username" required />
          </label>
          <label className="text-sm font-medium" htmlFor="password">
            Password
            <input className={fieldClass} id="password" name="password" type="password" autoComplete="current-password" required />
          </label>
          <button className="rounded-md bg-neutral-900 px-4 py-2.5 font-medium text-white dark:bg-neutral-100 dark:text-neutral-950" type="submit">
            Sign in
          </button>
        </form>
      )}
    </main>
  );
}
