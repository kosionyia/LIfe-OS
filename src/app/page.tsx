import Link from "next/link";
import { readEnvironment } from "@/lib/env";

export default function Home() {
  const { name, databaseHost } = readEnvironment(process.env);

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-lg flex-col justify-center gap-6 px-6 py-16">
      <h1 className="text-4xl font-semibold tracking-tight">Kaira OS</h1>
      <Link className="w-fit rounded-md bg-neutral-900 px-4 py-2.5 font-medium text-white dark:bg-neutral-100 dark:text-neutral-950" href="/login">
        Sign in
      </Link>
      {name !== "production" && (
        <dl className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 text-sm dark:divide-neutral-800 dark:border-neutral-800">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
            <dt className="text-neutral-600 dark:text-neutral-400">Environment</dt>
            <dd className="font-medium capitalize">{name}</dd>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
            <dt className="text-neutral-600 dark:text-neutral-400">Supabase target</dt>
            <dd className="font-medium">
              {name === "preview" ? "Development project" : (databaseHost ?? "Not configured")}
            </dd>
          </div>
        </dl>
      )}
    </main>
  );
}
