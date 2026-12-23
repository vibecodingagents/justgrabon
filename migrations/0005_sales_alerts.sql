-- Existing orders stay NULL so replaying historical webhooks cannot send new alerts.
-- New orders start at 0 and move to 1 when Cloudflare accepts the admin email.
ALTER TABLE orders ADD COLUMN admin_sent INTEGER CHECK (admin_sent IN (0, 1));
