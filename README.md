# JustGrabOn

Astro digital download shop for Cloudflare Workers, D1, private R2, Creem and Cloudflare Email Sending. See [architecture](ARCHITECTURE.md) for the data model, access rules and payment flow.

## Deploy from GitHub

Pushes to `codex/astro-storefront` on `vibecodingagents/justgrabon` run the Deploy JustGrabOn workflow. Only trusted maintainers should be able to push to the release branch. Tests use local D1 and R2. The workflow checks the branch head before it deploys. Migration `0004_catalog_previews.sql` adds six public preview listings with no payment or file credentials. They stay blocked at checkout until an admin explicitly converts them with a valid Creem ID and a private file. Clearing Published hides a preview. Demo purchases remain local to testing.

1. In Cloudflare, create the `justgrabon` Worker if missing and activate R2. Use the Cloudflare account that owns `justgrabon.com`.
2. In Account settings → Access management → Account API tokens, create a dedicated token. Grant Editor on the specific Worker, D1 Edit for database setup and migrations, and Workers R2 Storage Edit to provision the private bucket. Grant Workers Routes Write only on `justgrabon.com` for initial domain attachment or attach the domain in the dashboard. Avoid overriding an existing website. Check any existing database and bucket with the names below belong to this store.
3. Save `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` as GitHub Actions repository secrets. Once the private bucket exists, optionally set the Actions secret `R2_ALREADY_PROVISIONED` to `true` and remove R2 storage permissions from the token.
4. Push to the release branch or rerun the latest failed push under Actions. The release resolves or creates D1 `justgrabon` and R2 `justgrabon-files`, writes the D1 ID into the generated Worker config, applies pending migrations, and deploys. It checks that `/api/health` on the custom domain reports the deployed revision. If verification fails, check Worker logs, domain ownership and certificate status before retrying. Database migrations are not undone by a Worker rollback.
5. In Cloudflare, open Compute → Email Service → Email Sending and activate `justgrabon.com` with a blank subdomain. Confirm that DNS verification succeeds. The Worker uses the native `EMAIL` binding restricted to `orders@justgrabon.com`. Workers Paid is required for general customer delivery. Set `ADMIN_EMAIL` as a Worker secret for dashboard access. Email Routing for incoming support mail is separate. Keep payment credentials in the Worker. The checked-in configuration uses test mode. Complete the payment steps below before selling. The store uses one-time email links and has no ChatGPT login dependency.

## 1. Run the shop locally

Use Node.js 24 with npm. Run these commands from the project root.

```sh
npm ci
npm run demo
```

Open the localhost address printed by Astro. Keep development on loopback. A local demo without Creem credentials uses six example products. Choose a product, try sample checkout and download a test text file. Open /login with buyer@example.test for guest purchases or owner@example.test for the dashboard. Click Confirm sign-in. The /signup page collects a name and email. In production the one-time link must be confirmed before a new profile is saved. Existing customer names are preserved. These shortcuts only work in local development with no service keys. Do not share this dev server or point it at production resources.

## 2. Test

In a separate terminal, run the browser test against the local demo on port 4321. It adds sample orders and a draft to the local database. The cart test checks adding, removing, clearing, totals and file delivery across phone, tablet and desktop widths.

```sh
npx playwright install chromium
npm run e2e
node tests/accounts.mjs
```

Stop the dev server, then run the release checks. The Worker tests use isolated D1 and R2 with a simulated Creem API and the local Cloudflare email simulator. No API keys are required.

```sh
npm run check
npm run build
npm test
```

## 3. Prepare a staging deployment

Choose distinct names for staging and production. The commands below show production names. Change the names in wrangler.jsonc and the commands together for staging.

```sh
npx wrangler login
npx wrangler d1 create justgrabon
npx wrangler r2 bucket create justgrabon-files
```

Replace the zero database ID in wrangler.jsonc with the returned D1 ID. Set SITE_URL to the HTTPS origin without a trailing slash. Configure a monitored SUPPORT_EMAIL and a bare MAIL_FROM address on a domain activated for Cloudflare Email Sending. Match it to send_email.allowed_sender_addresses in the same file. Keep PAYMENT_MODE set to test for staging. This app stores sign-in sessions in D1 and disables unused Astro session storage.

```sh
npx wrangler d1 migrations apply DB --remote
npm run build
npx wrangler deploy
npx wrangler secret put ADMIN_EMAIL
npx wrangler secret put CREEM_API_KEY
npx wrangler secret put CREEM_WEBHOOK_SECRET
```

Provide values at the prompts in the configured Cloudflare account. Use a single email address in ADMIN_EMAIL. Use separate secret values for test and live. Do not commit secret values. For local test-mode integration, copy .dev.vars.example to .dev.vars, set the values and use a separate test database with a reachable HTTPS webhook. Never run tests/sample.sql remotely.

## 4. Connect products and delivery

- Apply the D1 migrations through `0005_sales_alerts.sql` before deploying the updated Worker. Existing single-product receipts continue to work.
- For multi-item checkout, create one additional, reusable one-time USD product in Creem, e.g. “JustGrabOn digital downloads”. Set `CREEM_CART_PRODUCT_ID` in `wrangler.jsonc` to its ID for the current test or live environment. Confirm that the product's tax category fits the catalog. Keep individual Creem IDs for single-item orders. If the cart product is missing, multi-item checkout stops and preserves the cart.
- In staging, add two products at different prices. Confirm Creem accepts the custom price in cents, shows the combined subtotal and returns that amount in the webhook. Verify that both files download separately, the email lists both titles, sales count one order and a refund removes access to both files. Local tests simulate Creem and Cloudflare Email Sending.
- Register the store origin followed by /api/webhook in Creem for checkout.completed, refund.created and dispute.created. Keep this path reachable by Creem. Save the endpoint signing secret using the command above.
- Create each Creem product as a one-time purchase in USD. At /account sign in as the admin, then visit /admin. Enter its exact Creem product ID and matching listed price. Keep the product hidden until a staging checkout succeeds, or test in the separate staging environment. A mismatched price will block delivery.
- Add the real descriptions, contents and image alt text. Upload a 4:3 cover in WebP, JPEG or PNG up to 2 MB and the private download up to 25 MB. Bundle a multi-file product in a ZIP. Publish, then test receipt email, library recovery, download and refund. Keep R2 public access disabled.
- If an order is recorded but email fails, check the Cloudflare Email Sending domain and sender allowlist and retry the same event in Creem. Replay is safe for order counts. A customer can still sign in through My library once email service is working.
- Set GA_ID to your GA4 measurement ID, rebuild, deploy and verify opt-in events. Review the privacy copy, support details, usage rights, refund policy and sale terms for your business before accepting orders.

### Admin sales notifications

After a signed Creem checkout is verified and saved, the Worker sends one sales alert per order to the existing `ADMIN_EMAIL` secret. Each message lists the products, total paid in USD, order ID, time in India and a link to the admin dashboard. Test orders carry a `[TEST]` prefix. Local demos and orders recorded before migration 0005 do not generate alerts.

Open `/admin#sales-alerts` and select **Send test email** to check the configured inbox without creating an order. Only an authenticated admin can use this action, up to three times per ten minutes. If a receipt or alert is pending, the dashboard identifies it separately. Email acceptance by Cloudflare does not guarantee inbox delivery. Check Cloudflare Email Sending for bounces. If a send failed, Creem retries the webhook and you can also replay it manually. The Worker skips accepted messages and orders that have been refunded or disputed.

## 5. Go live

Deploy a separate production Worker with its own D1, R2, live product IDs, live secrets and live webhook. Set PAYMENT_MODE to live, SITE_URL to https://justgrabon.com and GA_ID to the production property. Rebuild and deploy. Add justgrabon.com as the custom domain in the Cloudflare Worker settings when ready to switch traffic. Verify HTTPS, checkout and fulfillment on that domain. Submit https://justgrabon.com/sitemap.xml to Search Console. The initial migration has no paid listings.

References include [Creem webhooks](https://docs.creem.io/code/webhooks), [Creem checkout](https://docs.creem.io/skills/creem-api/REFERENCE), [Astro on Cloudflare](https://docs.astro.build/en/guides/deploy/cloudflare/) and [Email Sending](https://developers.cloudflare.com/email-service/get-started/send-emails/).
