// Astro 7 Cloudflare adapter reads this config; Wrangler JSON remains for local D1 migrations.
export default {
  worker: {
    name: "justgrabon",
    compatibilityDate: "2026-08-01",
    compatibilityFlags: ["nodejs_compat"],
    env: {
      DB: { type: "d1", name: "justgrabon", id: "00000000-0000-0000-0000-000000000000" },
      FILES: { type: "r2", name: "justgrabon-files" },
      EMAIL: { type: "send-email", allowedSenderAddresses: ["orders@justgrabon.com"] },
      SITE_URL: { type: "text", value: "https://justgrabon.com" },
      PAYMENT_MODE: { type: "text", value: "test" },
      CREEM_CHECKOUT: { type: "text", value: "hosted" },
      CREEM_HOSTED_PLANNER_ID: { type: "text", value: "prod_6VZhndl9kOxip40kJaTAs" },
      CREEM_CART_PRODUCT_ID: { type: "text", value: "prod_3NBhJ8lBTTNzqnESiuK9BP" },
      GA_ID: { type: "text", value: "" },
      SUPPORT_EMAIL: { type: "text", value: "support@justgrabon.com" },
      MAIL_FROM: { type: "text", value: "orders@justgrabon.com" }
    }
  }
};
