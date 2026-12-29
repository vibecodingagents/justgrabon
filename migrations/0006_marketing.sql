CREATE TABLE marketing (
 id INTEGER PRIMARY KEY CHECK(id=1), ga TEXT NOT NULL, pixel TEXT NOT NULL,
 gtm TEXT NOT NULL, verification TEXT NOT NULL, enabled INTEGER NOT NULL,
 updated INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE purchase_metrics (
 sale TEXT PRIMARY KEY REFERENCES orders(id), checkout TEXT UNIQUE,
 reported INTEGER
);
