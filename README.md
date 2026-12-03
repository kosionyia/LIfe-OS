# Kaira OS

Kaira OS is a private, single-owner app for planning goals, logging habits and reviewing progress. The starter verifies the app and database target before owner authentication and the first logging flow are built.

## Run locally

Use Node.js 24 and npm. If you use `nvm`, run `nvm use` in this directory.

```sh
npm ci
npm run dev
```

Open `http://127.0.0.1:3000`. On a fresh checkout the page shows **Local** and **Supabase target → Not configured**. That means the starter has no database connection settings. When configured, the local page displays the target hostname. The label shows configuration, so use the Supabase health check to verify connectivity.

```sh
npm test
npm run lint
npm run typecheck
npm run build
```

## Set the database target

With Docker running, create the network once and start the local services. The ports are bound to the loopback address.

```sh
docker network create --opt com.docker.network.bridge.host_binding_ipv4=127.0.0.1 kaira-os-local
npx supabase start --network-id kaira-os-local -x realtime,storage-api,imgproxy,edge-runtime,logflare,vector,supavisor
```

Copy `.env.example` to `.env.local` and fill in the API URL and `sb_publishable_…` key. For local Supabase, use the loopback URL from the CLI output. Local sign-up is disabled. Use `npx supabase status` to check service health and `npx supabase stop` when you are done with the local database. [Supabase local development](https://supabase.com/docs/guides/local-development)

If Docker is unavailable, use a separate hosted development project with test data. Use its default API URL and publishable key, and set `SUPABASE_DEVELOPMENT_PROJECT_REF` to its project subdomain. Keep `.env.local` in your local workspace. [Supabase project connection details](https://supabase.com/docs/guides/auth/quickstarts/nextjs)

| Where the app runs | `KAIRA_ENV` | Supabase target |
| --- | --- | --- |
| Local workstation / Vercel Development | `local` | Loopback Supabase or the designated hosted development project |
| Vercel Preview | `preview` | Hosted development project |
| Vercel Production | `production` | Separate production project |

Set the matching `KAIRA_ENV`, project URL and publishable key within each Vercel environment. Set both `SUPABASE_DEVELOPMENT_PROJECT_REF` and `SUPABASE_PRODUCTION_PROJECT_REF` in Preview and Production so builds can check the URL against the designated project and reject duplicate project refs. Keep Vercel system environment variables exposed so startup can compare `KAIRA_ENV` to `VERCEL_ENV`. Use the same designated project refs in both environments. [Vercel environment variables](https://vercel.com/docs/environment-variables) · [Vercel system variables](https://vercel.com/docs/environment-variables/system-environment-variables)

## First feature

Connect the development Supabase project, add the owner-only schema and authentication, and verify that anonymous and non-owner sessions are denied. Then wire up the first real mobile workflow from sign-in to category, scheduled habit, numeric entry and Today progress. See the [PRD](./kaira-os-prd.md) and [two-day plan](./mvp-two-day-plan.md).
