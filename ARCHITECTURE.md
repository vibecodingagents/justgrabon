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
  Astro --> Email[Cloudflare Email Sending]
  Email -->|Order and sign-in links| Visitor
  Email -->|Sales alerts| Owner
  Visitor -->|Opt-in metrics| GA[Google Analytics 4]
```

## Shopping and delivery

1. The shop and product pages read published items from D1. Search, price sorting and category filters run in the browser. Hearts are stored on that device.
2. Buy now submits one slug. The cart stores up to 25 unique slugs in a 30-day HttpOnly browser cookie. At checkout the Worker reloads published products from D1, compares the cart and prices with the displayed snapshot and checks R2. Changed carts return for review. A D1 batch records one intent and its priced checkout lines alongside the receipt token hash and payment environment. Single-item orders use the original Creem ID. Larger orders use one unit of the configured cart product with a server-calculated USD subtotal in cents as `custom_price`. Creem gets a unique request ID and a success URL. Creem handles card details.
3. A checkout redirect only starts a confirmation check. The Worker verifies the signature over the raw webhook body, then matches the completed checkout against its stored intent, product, paid state, quantity, currency and amount. It inserts a customer and an order in one D1 batch. Unique order and intent IDs prevent double counting.
4. The original browser can use the receipt cookie for up to an hour. The email links to the library. Returning buyers verify their checkout email via a single-use sign-in link. The link expires after 15 minutes. Customer sessions last seven days and the configured admin session lasts eight hours.
5. Every download checks the current order, payment environment, revocation status and session or receipt. Private files stream from R2 through the Worker. A copied URL by itself grants no access. Cover images use a separate public route restricted to the covers prefix.
6. A refund or dispute blocks the whole order, including a partial refund. A reversal received before checkout completion still blocks access. Review partial refunds and resolved disputes manually. Download counts represent successful requests to start downloads.
7. The Worker sends the customer receipt and admin sales alert independently once the order is stored. The D1 fields `sent` and `admin_sent` record separate acceptances. Each delivery has its own expiring claim in `throttle` to serialize concurrent retries. A failure returns HTTP 503 for webhook retry while the purchase remains downloadable. A crash between provider acceptance and the D1 update can still cause a duplicate. Test orders are labeled and local demo orders send no email.

## Storage and management

| Data | Where it lives | Purpose |
| --- | --- | --- |
| Products and homepage | D1 products and copy | Edit descriptions, USD prices, image alt text, file format, images, files and publication status |
| Customer access | D1 customers, auth and throttle | Email identities, hashed tokens, session expiry and request limits |
| Purchases | D1 intents, checkout_lines, orders, purchased_items and revoked | Reconcile checkout, prevent duplicate grants and enforce reversals |
| Sales | D1 sales and order_summary views | Gross including tax on active orders, buyers, order and download counts and latest 50 orders |
| Product files | Private R2 products prefix | Most recent file for all buyers of a slug |
| Public images | R2 covers prefix and static assets | Immutable file names and descriptive alt text |

The library uses the purchased_items view to list each download separately. The view falls back to the original product for orders created before the cart migration. The confirmation page removes purchased slugs from the browser cart after payment confirmation. A download is authorized for a specific order and item. Order summaries combine titles for email and administration while revenue is counted once per order.

Unpublishing hides a listing and keeps existing orders downloadable. Use a new slug for a different product. Replacing a file retains old objects in storage. Review retention, clean up obsolete versions and back up D1 and R2 before launching. Owner access requires a verified session matching the configured admin email. Protect that mailbox with MFA.

## Analytics and SEO

The website emits canonical URLs, a dynamic sitemap, robots rules, product and offer structured data, and social metadata. The first page includes a locally served WebP illustration and self-hosted fonts. A GA4 measurement ID enables consent controls on public catalog pages. GA4 measures page views, product selections and checkout starts. Sales are computed in D1 independently of analytics consent. Account and checkout confirmation pages have no GA scripts.

## Deployment boundary

The separate hosted preview uses ChatGPT identity and a simulated purchase flow. Deploy this repository to your own Cloudflare account for the public store. The production build disables local demo sign-in and simulated checkouts. Configure separate test and live credentials, databases and buckets. Never place purchased files, personal information or secrets in the public repository.
