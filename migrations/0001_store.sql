CREATE TABLE products (
 slug TEXT PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL, format TEXT NOT NULL,
 price INTEGER NOT NULL CHECK(price>0), description TEXT NOT NULL, contents TEXT NOT NULL,
 cover TEXT NOT NULL, alt TEXT NOT NULL, creem TEXT UNIQUE, file TEXT, published INTEGER DEFAULT 0,
 created INTEGER DEFAULT (unixepoch())
);
CREATE TABLE copy (id INTEGER PRIMARY KEY CHECK(id=1), headline TEXT, accent TEXT, intro TEXT);
INSERT INTO copy VALUES (1,'Digital tools for','creative minds.','Ready-to-use templates, guides and design assets to bring your next idea to life.');
CREATE TABLE customers(email TEXT PRIMARY KEY, created INTEGER DEFAULT (unixepoch()));
CREATE TABLE auth(token TEXT PRIMARY KEY, email TEXT NOT NULL, purpose TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE throttle (key TEXT PRIMARY KEY, hits INTEGER DEFAULT 1, expires INTEGER NOT NULL);
CREATE TABLE intents (
 id TEXT PRIMARY KEY, slug TEXT REFERENCES products, price INTEGER NOT NULL, creem TEXT NOT NULL,
 receipt TEXT NOT NULL UNIQUE, mode TEXT NOT NULL, created INTEGER DEFAULT (unixepoch())
);
CREATE TABLE orders(
 id TEXT PRIMARY KEY, intent TEXT NOT NULL UNIQUE REFERENCES intents, email TEXT NOT NULL REFERENCES customers,
 total INTEGER NOT NULL, created INTEGER DEFAULT (unixepoch()), sent INTEGER DEFAULT 0, downloads INTEGER DEFAULT 0
);
CREATE INDEX customer_orders ON orders(email,created);
CREATE TABLE revoked (id TEXT PRIMARY KEY, reason TEXT NOT NULL, created INTEGER DEFAULT (unixepoch()));
CREATE VIEW sales AS SELECT o.*,i.slug,i.price,i.mode,p.title,p.file,p.format,p.cover,p.alt,r.reason
 FROM orders o JOIN intents i ON i.id=o.intent JOIN products p ON p.slug=i.slug LEFT JOIN revoked r ON o.id=r.id;
