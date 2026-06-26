# Getting the Hospitality ERP online — clean, start to finish

This is the complete path from the zip on your machine to a live, working site on
your own domain. It's written to avoid the common deployment traps (the ones that
cause a **blank white screen**) — read the notes in **bold**, they're the parts
people get wrong.

You do **not** need Git installed. We deploy straight from the terminal.

---

## 0) What you'll need (15 minutes to set up accounts)

- **Node.js 18+** — check with `node -v`. If missing, install the LTS from nodejs.org, then **close and reopen your terminal**.
- A free **Supabase** account (database + auth + storage + functions) — supabase.com
- A free **Vercel** account (hosts the frontend) — vercel.com
- *(Optional)* A domain on **Cloudflare** if you want `hotel.yourdomain.com`
- *(Optional)* A **Paystack** account if you want guests to pay online — paystack.com

Unzip the project somewhere simple, e.g. `Documents/hospitality-erp`. Open that
folder in a terminal (or VS Code → Terminal → New Terminal).

---

## 1) Create the Supabase project (5 min)

1. supabase.com → **New project**. Give it a name, a strong **database password** (save it), pick a region near your guests.
2. Wait for it to finish provisioning (~2 min).

### Run the database schema

3. Left sidebar → **SQL Editor** (the `>_` icon) → **New query**.
4. Open `supabase/migrations/0001_initial_schema.sql` from the project, copy **all** of it, paste, click **Run**. You should see *"Success. No rows returned."* (An amber "destructive operation" warning is normal — it's just creating tables. Click **Run** through it.)
5. New query again → paste **all** of `supabase/migrations/0002_seed_reference_data.sql` → **Run**. Success.

That's 40+ tables with row-level security, the 14-role permission model, audit
triggers, and seed reference data — all live.

---

## 2) Create the storage bucket for branding (1 min)

The Settings → Branding screen uploads logos/letterheads here.

1. Left sidebar → **Storage** → **New bucket**.
2. Name it **exactly** `hotel-media`. Toggle **Public bucket = ON** (logos appear on invoices and the login screen). **Create**.

*(If you skip this, branding still works by pasting image URLs — the upload button just won't.)*

---

## 3) Deploy the edge functions (5 min)

These power the white-labelled AI, the public booking engine, and online payments.

Install the Supabase CLI and link your project (in the project folder):

```bash
npm install -g supabase
supabase login                 # opens the browser to authorise
supabase link --project-ref <YOUR_PROJECT_REF>
```

> **Where's `<YOUR_PROJECT_REF>`?** It's the 20-character string in your Supabase
> URL: `https://supabase.com/dashboard/project/`**`abcdefghijklmnopqrst`**. Use that,
> **not** the short code from the login screen.

Deploy the three functions:

```bash
supabase functions deploy ai-generate
supabase functions deploy book
supabase functions deploy pay
```

*(Docker not running? That's fine — the CLI bundles and uploads them anyway.)*

If you want **online payments**, set your Paystack secret first (then redeploy `pay`):

```bash
supabase secrets set PAYSTACK_SECRET_KEY=sk_live_xxxxxxxx
supabase functions deploy pay
```

*(No Paystack yet? Skip it. The "Pay now" button simply shows "not available" until you add the key.)*

---

## 4) Create your admin login (3 min)

1. Supabase → **Authentication** → **Users** → **Add user** → **Create new user**. Enter your email + password. **Create**.
2. Copy that user's **User UID** (the long `xxxxxxxx-xxxx-…` string in the row).
3. SQL Editor → New query. You need an organisation id to attach yourself to. Run this to make yourself a super admin of the seeded organisation:

```sql
-- Uses the first organisation in the database. Replace the UID with yours.
select public.assign_user_role(
  'PASTE-YOUR-USER-UID-HERE',
  (select id from public.organizations order by created_at limit 1),
  'super_admin'
);
```

Run it. You now hold the master role.

> If you'd rather start with your **own** organisation instead of the seed one,
> insert a row into `organizations` first and use its id above.

---

## 5) Point the app at Supabase and test locally (3 min)

1. Copy the example env file to a real one:
   - macOS/Linux: `cp .env.example .env.local`
   - Windows (PowerShell): `Copy-Item .env.example .env.local`
2. Open `.env.local` and fill in **two** values from Supabase → **Project Settings → API**:

```
VITE_SUPABASE_URL=https://<YOUR_PROJECT_REF>.supabase.co
VITE_SUPABASE_ANON_KEY=<your anon / public key>
```

> ⚠️ **The #1 cause of a blank screen.** Paste the **raw** values only.
> - The URL must be exactly `https://abcd….supabase.co` — **no** angle brackets, **no** quotes, and **never** a Markdown link like `https://abcd….supabase.co](https://abcd….supabase.co)`. If you see a `]` or a second copy of the URL, delete it.
> - The anon key is the long `sb_publishable_…` (or `eyJ…`) string — the **public** one, **not** the project ref and **not** the `service_role` secret.

3. Install and run a production preview:

```bash
npm install
npm run build
npm run preview
```

Open the `localhost:4173` link it prints. You should get the **login screen**;
sign in with the user from step 4 and land on the dashboard with the full sidebar.
**If this works locally, the app is correct** — any blank screen after deploying is
an environment/setup issue, covered in step 8.

---

## 6) Deploy to Vercel (5 min, no Git needed)

```bash
npm install -g vercel
vercel            # first run: log in + answer the prompts
```

Answer the prompts: **Set up and deploy** → *Yes* · scope → your account · link to
existing → *No* · project name → accept default · directory → `./` · modify
settings → **No** (it auto-detects Vite). It builds and gives you a
`https://…vercel.app` URL.

Now add your env vars to Vercel and redeploy:

1. vercel.com → your project → **Settings → Environment Variables**.
2. Add **both** keys with the **same raw values** as your `.env.local`:
   - `VITE_SUPABASE_URL` → `https://<ref>.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` → your anon key

> ⚠️ **The #2 cause of a blank screen.** For **each** variable, tick **all three**
> environments — **Production, Preview, and Development**. Vercel builds your live
> site with the **Production** scope; if the keys are only ticked for Development,
> the live build has no keys and crashes to white. (And re-check the no-Markdown-link
> rule from step 5 — same trap, same fix.)

3. Redeploy so the keys bake in: in the terminal run

```bash
vercel --prod
```

Open the production URL in a fresh private window — you should see the login screen.

*(The included `vercel.json` already handles SPA routing, so refreshing on
`/reports` or any inner page won't 404.)*

---

## 7) Put it on your own domain (5 min, optional)

Use a **subdomain** like `hotel.yourdomain.com` — it's one DNS record and avoids
path-rewrite complexity.

1. Vercel → project → **Settings → Domains → Add** → type `hotel.yourdomain.com`.
2. Vercel shows a target (usually `cname.vercel-dns.com`). In **Cloudflare → DNS → Records → Add record**:
   - Type **CNAME** · Name **hotel** (just the subdomain part) · Target **cname.vercel-dns.com**
   - **Proxy status: DNS only** (grey cloud, not orange) — this lets the SSL certificate issue.
   - Save.
3. Back in Vercel, **Refresh**. Within a few minutes it goes **Valid** and HTTPS is live.

> If Vercel says *"Invalid Configuration"* the record isn't found yet — wait or
> double-check the name is just `hotel`. If it says *"Proxy detected,"* switch the
> Cloudflare cloud to **grey (DNS only)**. A *"DNS Change Recommended"* notice is
> cosmetic — if the site loads, you're done.

---

## 8) First-run configuration inside the app (5 min)

Sign in as your super admin, then:

1. **Settings → Property** — set the hotel name, contact, currency (`NGN`), check-in/out times.
2. **Settings → Branding** — upload your logo (or paste a URL). It now brands the sidebar, login, and documents.
3. **AI Settings** (super-admin only) — choose your AI provider, paste its API key, set a monthly quota, toggle **enabled**. The Executive Copilot now works, branded as *Hospitality Intelligence* — guests and staff never see the provider name.
4. **Rooms** — create room types, rates, and rooms so there's inventory to sell.
5. **POS → Manage items** — add your common bar/restaurant items.
6. **Booking link** — your public booking page is:
   `https://hotel.yourdomain.com/book?p=<property-id>`
   Get `<property-id>` from Supabase (Table editor → `properties` → your row's `id`), and put that link on your website / social bios.
7. **Online payments** — once `PAYSTACK_SECRET_KEY` is set (step 3), guests can pay folio balances from their portal. In Paystack, set your callback/redirect to your portal URL.

---

## Troubleshooting a blank white screen

It's almost always one of these — open the page, press **F12 → Console** to confirm:

| Console message | Cause | Fix |
|---|---|---|
| `Missing Supabase environment variables` | Env vars not set for **Production** | Step 6 — tick Production + Preview + Development, redeploy |
| `Invalid supabaseUrl: URL is malformed` | The URL value was pasted as a Markdown link or has a stray `]` | Step 5 — set it to the clean `https://<ref>.supabase.co` only |
| 404s on `/assets/…` | A leftover `base:` path in `vite.config.ts` | This project has none — don't add one for subdomain hosting |
| Page works but refresh 404s | SPA routing | `vercel.json` (included) handles it — make sure it deployed |

**Golden rule:** if `npm run preview` works locally (step 5) but the deployed site
is blank, it is **not** a code problem — it's an env var on Vercel. Start there.

---

## What you have running

A multi-tenant hospitality platform: 14 staff & guest modules, an Executive Copilot
with a white-labelled AI engine, a guest self-service portal, a public booking
engine, online payments, multi-property switching, notifications, and reporting —
on Supabase + Vercel, behind row-level security, on your own domain.
