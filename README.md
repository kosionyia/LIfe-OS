# Kaira OS

Kaira OS is a private, single-owner app for planning goals, logging habits and reviewing progress. Email and password sign-in opens the private Today page for the designated owner.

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

## Assign the owner

Apply the migrations to the running local database.

```sh
npx supabase migration up --local
```

In [local Supabase Studio](http://127.0.0.1:54323), create a confirmed user under **Authentication → Users**. Copy that user’s UID and run this statement in Studio’s SQL Editor, replacing `OWNER_USER_UID` with the UID.

```sql
insert into public.profiles (id) values ('OWNER_USER_UID');
```

The database allows one owner profile. The app checks that profile on the server before rendering Today, and database row-level security gives the owner alone permission to read it. For a hosted environment, apply the migration there and assign the UID created in that environment. Keep public sign-up disabled in that project's Auth settings.

Open `http://127.0.0.1:3000/login` and sign in. You should land on **Today**. After signing out, opening `/app` should take you back to sign-in.

## Create a category

From **Today**, select **Manage categories**, enter a name, and select **Save category**. The saved category appears below the form and stays there after a refresh. Category names are trimmed and must be unique for the owner, regardless of capitalization.

## Create a daily habit

From **Today**, select **Manage habits**. Enter a habit name, choose one of your categories, and enter a positive daily target and its unit. For example, save **Skipping** under **Fitness** with a target of **200** and the unit **skips**. The habit and target appear on both **Habits** and **Today**.

## Log a daily habit

On **Today**, select **Log** next to a habit, enter the amount you just did, and select **Save entry**. Add another entry whenever you do more. For a target of 200 skips, separate entries of 120 and 80 add up to **200 / 200 skips**, with **Completed today** shown once. Totals use the Africa/Lagos calendar day. A retried submission counts once.

## Plan a goal

From **Today**, select **Manage goals**. Choose a category and time horizon, then save the goal. To break down an annual goal, create a monthly goal and select the annual goal in **Parent goal**. Open a goal to see its links and add milestones or one-off tasks. You can give each item a due date, link a task to a milestone, and mark either item done or reopen it.

Select **Edit goal** on a goal’s detail page to update its title, category, time horizon, dates, or parent. The goal keeps its milestones and tasks when you save.

Use **Complete goal** or **Reopen goal** on the goal page to move it between **Active** and **Completed**. **Archive goal** moves it to **Archived**. **Restore goal** returns it to its previous status with its links, milestones, and tasks intact.

Choose **Done or undone** or **Milestones** under **Progress type** when creating or editing a goal. Existing goals start with **Done or undone**. Milestone progress gives each milestone equal weight, so completing two out of four shows **50%**.

Choose **Running total** to add entries, **Latest-value snapshot** to show the newest value, or **Manual percentage** to record your own percentage from 0 to 100. Use **Log progress** on the goal page. For example, savings snapshots of **₦50,000** and **₦70,000** show **₦70,000** as the current value and both entries with their original timestamps in **Progress history**. Dates use Africa/Lagos. Each entry keeps its original progress type and unit.
