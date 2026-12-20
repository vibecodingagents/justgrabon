CREATE TABLE checkout_lines (
  intent TEXT NOT NULL REFERENCES intents(id), slug TEXT NOT NULL REFERENCES products(slug),
  price INTEGER NOT NULL CHECK(price>0), position INTEGER NOT NULL,
  PRIMARY KEY(intent,slug)
);
CREATE VIEW purchased_items AS
 SELECT s.id,s.intent,s.email,s.created,s.mode,s.reason,s.downloads,
        p.slug,p.title,p.format,p.file,p.cover,p.alt,
        COALESCE(l.price,s.total) AS total,COALESCE(l.position,0) AS position
 FROM sales s LEFT JOIN checkout_lines l ON l.intent=s.intent
 JOIN products p ON p.slug=COALESCE(l.slug,s.slug);
CREATE VIEW order_summary AS
 SELECT s.id,s.intent,s.email,s.created,s.mode,s.reason,s.total,s.downloads,s.sent,
        (SELECT group_concat(p.title,' + ') FROM purchased_items p WHERE p.intent=s.intent) AS title
 FROM sales s;
