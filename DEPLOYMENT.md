# Deployment Guide

This guide takes the platform from an empty Supabase project to a live deployment at
**hotel.negolinks.com**. It assumes you have the repo cloned and `npm install` has run
cleanly.

The stack splits cleanly into three hosted pieces:

| Layer | Host | What lives here |
|-------|------|-----------------|
| PostgreSQL + Auth + Storage + Edge Functions | **Supabase** | All data, the RLS boundary, the white-labelled AI function |
| Static PWA frontend | **Vercel** | The compiled React app |
| DNS + CDN + TLS | **Cloudflare** | `hotel.negolinks.com` → Vercel, edge caching |

---

## 1. Supabase

### 1.1 Create the project

1. Create a new project at https://supabase.com/dashboard.
2. Note the **Project URL** and the **anon public** key (Project Settings → API).
3. Note the **service_role** key as well — it is used only by the Edge Function and must
   never be exposed to the browser.

### 1.2 Run the migrations

Install the CLI and link the project:

```bash
npm i -g supabase
supabase login
supabase link --project-ref YOUR-PROJECT-REF
```

Push the schema. `0001_initial_schema.sql` creates every table, enum, trigger, function,
and RLS policy; `0002_seed_reference_data.sql` inserts the subscription tiers.

```bash
supabase db push
```

If you prefer the dashboard, paste each migration file into the SQL Editor **in order**
(0001 then 0002) and run them. The schema is validated against the Postgres grammar, so it
applies in one pass.

### 1.3 Bootstrap the first super admin

RLS denies everything by default, so you need one super admin before the app is usable.

1. Create the user: Authentication → Users → **Add user** (email + password). Copy the
   resulting UUID.
2. Open `0002_seed_reference_data.sql`, find the commented bootstrap block at the bottom,
   uncomment it, and replace the placeholder UUID with the one you just copied. It inserts
   a `profiles` row and a `user_roles` row with `role = 'super_admin'`.
3. Run that block in the SQL Editor.

From here, the super admin can create organizations, properties, and invite other users
through the app — no more manual SQL.

### 1.4 Storage buckets

Create these buckets (Storage → New bucket). Keep them **private**; the app issues signed
URLs.

| Bucket | Holds |
|--------|-------|
| `guest-documents` | Guest ID scans |
| `invoices` | Generated invoice PDFs |
| `receipts` | Generated receipt PDFs |
| `staff-documents` | Employee files |
| `hotel-media` | Logos, banners, letterheads, stamps |

Branding assets (logo/letterhead/stamp) live in `hotel-media`; the document generator pulls
them at render time so every PDF/Word/Excel export carries hotel branding only.

### 1.5 Deploy the AI Edge Function

This is the **only** place a provider name ever appears, and it stays server-side.

```bash
supabase functions deploy ai-generate
supabase functions deploy book
```

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically. If you want a
single fallback key instead of per-organization keys, set it as a secret:

```bash
supabase secrets set FALLBACK_AI_KEY=sk-...
```

Otherwise, leave it unset and configure the provider/key per organization in the in-app
**AI Settings** module (writes to the `ai_settings` table, which only super admins can read).

---

## 2. Frontend (Vercel)

### 2.1 Generate the typed database client (recommended)

The repo ships a permissive `src/types/database.ts` stub so the app compiles immediately.
For full type-safety against your live schema:

```bash
npm run types   # wraps: supabase gen types typescript --linked > src/types/database.ts
```

### 2.2 Build locally once to confirm

```bash
npm run build
```

### 2.3 Import into Vercel

1. New Project → import the Git repo.
2. Framework preset: **Vite** (auto-detected). Build command `npm run build`, output
   directory `dist`.
3. Add environment variables (Project → Settings → Environment Variables):

   | Key | Value |
   |-----|-------|
   | `VITE_SUPABASE_URL` | `https://YOUR-PROJECT-REF.supabase.co` |
   | `VITE_SUPABASE_ANON_KEY` | your anon public key |

   Only `VITE_`-prefixed vars reach the browser, and the anon key is safe to expose because
   RLS is the real boundary. The service_role key and the AI key are **never** added here.
4. Deploy. Vercel gives you a `*.vercel.app` URL — confirm it loads and you can sign in as
   the super admin.

---

## 3. DNS + TLS (Cloudflare)

Pointing `hotel.negolinks.com` at Vercel:

1. In Vercel: Project → Settings → Domains → add `hotel.negolinks.com`. Vercel shows the
   target (a `cname.vercel-dns.com` value).
2. In Cloudflare DNS for `negolinks.com`, add a **CNAME**:
   - Name: `hotel`
   - Target: the value Vercel gave you
   - Proxy status: **DNS only (grey cloud)** for the initial certificate issuance. Once
     Vercel reports the domain as Valid, you may switch to **Proxied (orange cloud)** to get
     Cloudflare's CDN and WAF in front.
3. Wait for Vercel to show the domain as **Valid Configuration** — TLS is provisioned
   automatically.

If you proxy through Cloudflare, set SSL/TLS mode to **Full (strict)** so Cloudflare↔Vercel
stays encrypted end-to-end.

---

## 4. Post-deploy checklist

- [ ] Migrations applied (0001 + 0002), no errors.
- [ ] Super admin can sign in.
- [ ] Super admin created an organization + property; a second user scoped to that org
      **cannot** see other orgs' data (RLS smoke test).
- [ ] Storage buckets exist and are private.
- [ ] `ai-generate` deployed; AI Settings configured with a provider + key; the dashboard
      Copilot card returns a result labelled **Hospitality Intelligence** (no provider name
      anywhere in the UI or network response body).
- [ ] `hotel.negolinks.com` resolves over HTTPS and loads the app.
- [ ] PWA installs (the manifest + service worker are emitted by `vite-plugin-pwa`; the
      icons in `public/` are picked up automatically).

---

## 5. Operating notes

**Rotating the AI provider or key.** Change the row in `ai_settings` (via the AI Settings
UI). No redeploy, no frontend change — the Edge Function reads it on the next call.

**Provider API terms.** Whichever model provider you configure, you remain responsible for
complying with that provider's API terms and acceptable-use policy. White-labelling the
*UI* is standard SaaS practice; it does not change your obligations to the upstream provider.

**Scaling off shared infrastructure.** Tenancy is enforced by `organization_id` + RLS on a
shared schema, which scales to thousands of tenants. If a large customer later needs
dedicated infrastructure, you can move their `organization_id` partition to its own Supabase
project without schema changes — the table definitions are identical.

**Backups.** Enable Point-in-Time Recovery in Supabase (Database → Backups) before going
live with real guest data.
