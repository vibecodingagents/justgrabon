# JustGrabOn — digital product store for a CMS website

Sell a downloadable CMS with license keys, a customer dashboard and an admin panel.
Runs entirely on **Cloudflare** (Workers + D1 + R2 + KV) with **Creem** payments.

| Part | Where |
|---|---|
| Public site (home, pricing, demo, blog, changelog, legal) | `src/app/(site)` |
| Customer dashboard (downloads, licenses, orders, billing) | `src/app/account` |
| Admin panel (dashboard, orders, customers, licenses, plans, releases, content, blog) | `src/app/admin` |
| Creem checkout / webhook | `src/app/api/checkout`, `src/app/api/webhooks/creem` |
| License API for installed CMS copies | `src/app/api/v1/licenses/[action]` |
| Secure ZIP downloads from R2 | `src/app/api/download/[releaseId]` |
| Database schema + migrations | `src/db/schema.ts`, `drizzle/` |

Stack: Next.js 16 (App Router) on Cloudflare Workers via OpenNext · D1 + Drizzle ORM · R2 · KV · Tailwind CSS 4 · Resend email · magic-link sign-in.

## How a sale works

1. Customer clicks **Buy** → `POST /api/checkout` creates a Creem checkout and redirects to it.
2. Creem sends `checkout.completed` → `/api/webhooks/creem` verifies the signature, records the event once, creates the user, order and a license key (`JGO-XXXX-XXXX-XXXX-XXXX`), and emails a one-click dashboard link.
3. Customer downloads the ZIP from the dashboard; the Worker checks the license and streams it from the private R2 bucket.
4. `refund.created` / `dispute.created` → order marked, licenses revoked automatically.

## License API (call it from the CMS)

`POST /api/v1/licenses/activate | validate | deactivate` with JSON `{ "key": "JGO-…", "domain": "example.com" }`

```json
{ "valid": true, "plan": "pro", "sites_allowed": 5, "activations": 2, "updates_until": "2027-12-13T00:00:00.000Z", "updates_active": true }
```
Errors return `{ "valid": false, "error": "license_not_found | license_revoked | activation_limit_reached | domain_not_activated" }`.

## Local development

```bash
npm install
cp .dev.vars.example .dev.vars        # put your email in ADMIN_EMAILS
npm run db:migrate:local
npm run dev                           # http://localhost:3000
```
Without `RESEND_API_KEY`, sign-in shows a **“Dev mode: sign in now”** button instead of emailing.
Sign in with an `ADMIN_EMAILS` address to open `/admin`.

## Cloudflare setup (one time)

```bash
npx wrangler login
npx wrangler d1 create justgrabon-db-staging        # copy database_id into env.staging in wrangler.jsonc
npx wrangler d1 create justgrabon-db                # copy database_id into the top-level d1_databases
npx wrangler r2 bucket create justgrabon-files-staging
npx wrangler r2 bucket create justgrabon-files
npx wrangler kv namespace create KV --env staging   # copy id into env.staging
npx wrangler kv namespace create KV                 # copy id into the top level
```
Add **justgrabon.com** to Cloudflare (DNS) — the Workers use it as a custom domain
(`staging.justgrabon.com` for staging, `justgrabon.com` + `www` for production).

Secrets (repeat without `--env staging` for production):
```bash
npx wrangler secret put CREEM_API_KEY --env staging          # test-mode key for staging
npx wrangler secret put CREEM_WEBHOOK_SECRET --env staging
npx wrangler secret put RESEND_API_KEY --env staging
npx wrangler secret put ADMIN_EMAILS --env staging           # comma-separated
```

## Creem setup

1. Set `CREEM_API_KEY` for the environment (a `creem_test_` key for staging, a live `creem_` key for production).
2. Admin panel → **Plans & pricing** → **Sync all plans to Creem**. This creates (or updates) one-time
   products keyed by `external_id` (`justgrabon-starter`, `-pro`, `-agency`) and stores their IDs, so reruns never
   duplicate. Re-sync after changing a plan's name, price or features. Plans without a Creem ID can't be bought.
3. Creem → Developers → Webhooks → add `https://staging.justgrabon.com/api/webhooks/creem`
   (production: `https://justgrabon.com/api/webhooks/creem`) and copy the signing secret into `CREEM_WEBHOOK_SECRET`.

## Deploy (GitHub Actions)

`.github/workflows/deploy.yml` type-checks and lints every push and PR, then:

* push to **`staging`** → migrates D1 and deploys the `justgrabon-staging` Worker
* push to **`main`** → migrates D1 and deploys production

Add repository secrets **`CLOUDFLARE_API_TOKEN`** (template “Edit Cloudflare Workers” + D1 edit) and
**`CLOUDFLARE_ACCOUNT_ID`**. Until they exist, the deploy step is skipped with a warning.

Manual deploy: `npm run deploy:staging` or `npm run deploy:prod`.

## Before launch

- Replace the placeholder testimonials in `src/app/(site)/page.tsx` with real customer quotes.
- Have the starter legal pages (`src/app/(site)/legal/[slug]/page.tsx`) reviewed for your business.
- Upload your first CMS ZIP in **Admin → Releases**.
