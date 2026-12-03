import { readEnvironment } from "@/lib/env";

export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url || !publishableKey) {
    return null;
  }

  return {
    url,
    publishableKey,
    cookieOptions: {
      httpOnly: true,
      secure: readEnvironment(process.env).name !== "local",
    },
  };
}
