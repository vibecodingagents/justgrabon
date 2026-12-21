-- Local tests only. Enable simulated checkout for the six catalog previews.
UPDATE products SET is_sample=0, creem='demo_' || slug, file='demo/' || slug || '.txt'
WHERE is_sample=1 AND slug IN ('creator-hub','brand-kit','prompt-book','budget','social','planner');
