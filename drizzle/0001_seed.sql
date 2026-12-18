INSERT OR IGNORE INTO `plans` (`id`,`name`,`tagline`,`price_cents`,`currency`,`sites_allowed`,`updates_months`,`features`,`highlighted`,`sort_order`) VALUES
('starter','Starter','For your first website',4900,'USD',1,6,'["1 website license","Full CMS source code","Responsive themes","6 months of updates","Email support"]',0,1),
('pro','Pro','For freelancers & growing brands',12900,'USD',5,12,'["5 website licenses","Everything in Starter","Blog, SEO & analytics modules","12 months of updates","Priority support"]',1,2),
('agency','Agency','For agencies & resellers',29900,'USD',0,0,'["Unlimited websites","Everything in Pro","White-label admin panel","Lifetime updates","Priority support + onboarding call"]',0,3);
--> statement-breakpoint
INSERT OR IGNORE INTO `faqs` (`id`,`question`,`answer`,`sort_order`) VALUES
('faq-1','What exactly do I get?','The full CMS source code as a ZIP, a license key, documentation, and access to updates for the period of your plan.',1),
('faq-2','Is this a one-time payment?','Yes. Every plan is a one-time payment. You keep the version you bought forever; the plan only decides how long you receive new updates.',2),
('faq-3','Does it work on mobile and tablets?','Yes. Both the public website and the admin panel are fully responsive on phones, iPads and desktops.',3),
('faq-4','Where can I host it?','On the hosting of your choice. The documentation includes step-by-step install guides for popular hosts.',4),
('faq-5','Can I get a refund?','Yes. If the CMS does not work as described, contact us within 14 days of purchase for a full refund.',5),
('faq-6','How do payments and taxes work?','Payments are processed by Creem, our merchant of record, which handles VAT and sales tax worldwide. You receive a proper invoice.',6);
