-- Preserve IDs and verification, pause only marketing during incident review.
UPDATE marketing SET enabled=0, updated=unixepoch() WHERE id=1;
