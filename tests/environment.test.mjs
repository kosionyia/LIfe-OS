import assert from "node:assert/strict";
import { test } from "node:test";
import { readEnvironment } from "../src/lib/env.ts";

const developmentUrl = "https://kaira-dev.supabase.co";
const productionUrl = "https://kaira-prod.supabase.co";
const publishableKey = "sb_publishable_test";
const projectRefs = {
  SUPABASE_DEVELOPMENT_PROJECT_REF: "kaira-dev",
  SUPABASE_PRODUCTION_PROJECT_REF: "kaira-prod",
};

test("local development can start with no database or with a loopback database", () => {
  assert.deepEqual(readEnvironment({}), { name: "local", databaseHost: null });
  assert.deepEqual(
    readEnvironment({
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey,
    }),
    { name: "local", databaseHost: "127.0.0.1:54321" },
  );
});

test("a hosted deployment requires its matching environment label and database", () => {
  assert.throws(() => readEnvironment({ VERCEL_ENV: "preview" }), /must match/);
  assert.throws(
    () => readEnvironment({ KAIRA_ENV: "preview", VERCEL_ENV: "preview" }),
    /valid NEXT_PUBLIC_SUPABASE_URL/,
  );
});

test("preview accepts development and rejects the production project", () => {
  const env = {
    ...projectRefs,
    KAIRA_ENV: "preview",
    VERCEL_ENV: "preview",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey,
  };

  assert.deepEqual(
    readEnvironment({ ...env, NEXT_PUBLIC_SUPABASE_URL: developmentUrl }),
    { name: "preview", databaseHost: "kaira-dev.supabase.co" },
  );
  assert.throws(
    () => readEnvironment({ ...env, NEXT_PUBLIC_SUPABASE_URL: productionUrl }),
    /expected project/,
  );
  assert.throws(
    () => readEnvironment({
      ...env,
      SUPABASE_DEVELOPMENT_PROJECT_REF: projectRefs.SUPABASE_PRODUCTION_PROJECT_REF,
      NEXT_PUBLIC_SUPABASE_URL: productionUrl,
    }),
    /different Supabase projects/,
  );
});

test("production requires the production project and the development server rejects production mode", () => {
  const env = {
    ...projectRefs,
    KAIRA_ENV: "production",
    VERCEL_ENV: "production",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey,
  };

  assert.deepEqual(
    readEnvironment({ ...env, NEXT_PUBLIC_SUPABASE_URL: productionUrl }),
    { name: "production", databaseHost: "kaira-prod.supabase.co" },
  );
  assert.throws(
    () => readEnvironment({ ...env, NEXT_PUBLIC_SUPABASE_URL: developmentUrl }),
    /expected project/,
  );
  assert.throws(
    () => readEnvironment({ ...env, NODE_ENV: "development" }),
    /requires KAIRA_ENV=local/,
  );
});

test("a browser-visible setting rejects a Supabase secret key", () => {
  assert.throws(
    () => readEnvironment({
      NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54321",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_test",
    }),
    /must be an sb_publishable_ key/,
  );
});

test("local development rejects the production endpoint when using hosted Supabase", () => {
  const env = {
    ...projectRefs,
    NODE_ENV: "development",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey,
  };

  assert.equal(
    readEnvironment({ ...env, NEXT_PUBLIC_SUPABASE_URL: developmentUrl }).databaseHost,
    "kaira-dev.supabase.co",
  );
  assert.throws(
    () => readEnvironment({ ...env, NEXT_PUBLIC_SUPABASE_URL: productionUrl }),
    /expected project/,
  );
});
