# JustGrabOn architecture

The storefront and admin panel share a single Astro application on Cloudflare Workers. The website renders HTML on the server. Customers can buy without creating a password. All prices and sales totals use integer USD cents.

```mermaid
flowchart TD
  Visitor[Shopper] --> Astro[Astro on Cloudflare Workers]
  Owner[Store owner] --> Admin[Admin panel]
  Admin --> Astro
  Astro --> D1[(D1)]
  Astro --> R2[(Private R2 bucket)]
  Astro --> Creem[Creem hosted checkout]
  Creem -->|Signed webhook| Astro
  Astro --> Resend[Resend]
  Resend -->|Order and sign-in links| Visitor
  Visitor -->|Opt-in metrics| GA[Google Analytics 4]
```

## Shopping and delivery

1. The shop and product pages read published items from D1. Search, price sorting and category filters run in the browser. Hearts are stored on that device.
2. The checkout form submits a slug. The Worker looks up the USD price, Creem ID and file on the server. It saves an intent with a snapshot of the price, a hash of a browser receipt token and the payment environment. Creem gets a unique request ID and a success URL. Creem handles card details.
3. A checkout redirect only starts a confirmation check. The Worker verifies the signature over the raw webhook body, then matches the completed checkout against its stored intent, product, paid state, quantity, currency and amount. It inserts a customer and an order in one D1 batch. Unique order and intent IDs prevent double counting.
4. The original browser can use the receipt cookie for up to an hour. The email links to the library. Returning buyers verify their checkout email via a single-use sign-in link. The link expires after 15 minutes. Customer sessions last seven days and the configured admin session lasts eight hours.
5. Every download checks the current order, payment environment, revocation status and session or receipt. Private files stream from R2 through the Worker. A copied URL by itself grants no access. Cover images use a separate public route restricted to the covers prefix.
6. A refund or dispute blocks the whole order, including a partial refund. A reversal received before checkout completion still blocks access. Review partial refunds and resolved disputes manually. Download counts represent successful requests to start downloads.

## Storage and management

| Data | Where it lives | Purpose |
| --- | --- | --- |
| Products and homepage | D1 products and copy | Edit descriptions, USD prices, image alt text, file format, images, files and publication status |
| Customer access | D1 customers, auth and throttle | Email identities, hashed tokens, session expiry and request limits |
| Purchases | D1 intents, orders and revoked | Reconcile checkout, prevent duplicate grants and enforce reversals |
| Sales | D1 sales view | Gross including tax on active orders, buyers, order and download counts and latest 50 orders |
| Product files | Private R2 products prefix | Most recent file for all buyers of a slug |
| Public images | R2 covers prefix and static assets | Immutable file names and descriptive alt text |

Unpublishing hides a listing and keeps existing orders downloadable. Use a new slug for a different product. Replacing a file retains old objects in storage. Review retention, clean up obsolete versions and back up D1 and R2 before launching. Owner access requires a verified session matching the configured admin email. Protect that mailbox with MFA.

## Analytics and SEO

The website emits canonical URLs, a dynamic sitemap, robots rules, product and offer structured data, and social metadata. The first page includes a locally served WebP illustration and self-hosted fonts. A GA4 measurement ID enables consent controls on public catalog pages. GA4 measures page views, product selections and checkout starts. Sales are computed in D1 independently of analytics consent. Account and checkout confirmation pages have no GA scripts.

## Deployment boundary

The separate owner-only hosted preview uses a shared demonstration identity and a simulated purchase flow. Keep it private. Deploy this repository to your own Cloudflare account for the public store. The production build disables local demo sign-in and simulated checkouts. Configure separate test and live credentials, databases and buckets. Never place purchased files, personal information or secrets in the public repository.
