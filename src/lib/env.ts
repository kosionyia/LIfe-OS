type EnvironmentName = "local" | "preview" | "production";

type AppEnvironment = {
  name: EnvironmentName;
  databaseHost: string | null;
};

export function readEnvironment(env: NodeJS.ProcessEnv): AppEnvironment {
  const name = env.KAIRA_ENV?.trim() || "local";

  if (name !== "local" && name !== "preview" && name !== "production") {
    throw new Error("KAIRA_ENV must be local, preview, or production.");
  }

  if (env.VERCEL === "1" || env.VERCEL_ENV) {
    const vercelEnvironment = env.VERCEL_ENV === "development" ? "local" : env.VERCEL_ENV;
    if (name !== vercelEnvironment) {
      throw new Error("KAIRA_ENV must match the Vercel environment (development maps to local).");
    }
  }

  if (env.NODE_ENV === "development" && name !== "local") {
    throw new Error("The development server requires KAIRA_ENV=local.");
  }

  const url = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (name === "local" && !url && !key) {
    return { name, databaseHost: null };
  }

  if (!url || !key || !URL.canParse(url)) {
    throw new Error("Set a valid NEXT_PUBLIC_SUPABASE_URL and a Supabase publishable key.");
  }

  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    throw new Error("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be an sb_publishable_ key.");
  }

  const endpoint = new URL(url);
  if (endpoint.pathname !== "/" || endpoint.search || endpoint.hash || endpoint.username || endpoint.password) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL must contain only the project origin.");
  }

  const isLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname);
  if (name === "local" && isLoopback && ["http:", "https:"].includes(endpoint.protocol)) {
    return { name, databaseHost: endpoint.host };
  }

  const developmentRef = env.SUPABASE_DEVELOPMENT_PROJECT_REF?.trim();
  const productionRef = env.SUPABASE_PRODUCTION_PROJECT_REF?.trim();
  const expectedRef = name === "production" ? productionRef : developmentRef;

  if (!expectedRef || (name !== "local" && (!developmentRef || !productionRef))) {
    throw new Error("Set the Supabase project references for this environment.");
  }

  if (developmentRef && developmentRef === productionRef) {
    throw new Error("Development and production must use different Supabase projects.");
  }

  if (endpoint.origin !== `https://${expectedRef}.supabase.co`) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL does not match the expected project for this environment.");
  }

  return { name, databaseHost: endpoint.host };
}
