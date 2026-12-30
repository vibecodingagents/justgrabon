# JustGrabOn security remediation

The Google Security Issues report listed Deceptive pages with no sample URLs. These
changes reduce known risk; they do not establish the original cause or certify
that the live site or downloadable files are malware-free.

- Upgrade Astro and Cloudflare adapter. Retain the Wrangler release safety gate
  using the validated adapter output. Pin patched SVG optimizer dependencies.
- Pause marketing using a migration preserving all identifiers and verification.
  GTM is suspended in runtime code because a remotely published container can
  load other scripts. Direct GA and Meta require explicit admin re-enable and
  visitor consent. Verify actual browser network requests before re-enabling.
- Per-response CSP nonce for all inline application scripts, explicit script and
  form destinations, clickjacking, HTTPS HSTS, permissions and referrer controls.
- Require purchase-owner session for conversion reporting. Guest purchases
  continue to be fulfilled; their analytics may be missing until sign-in.
- Validate uploaded cover signatures, restrict file formats, reject malformed
  archives, risky executable extensions, traversal, symlinks and extreme
  archive expansion claims. Store SHA-256 metadata for new uploads. These are
  structural checks, NOT full antivirus scanning. Existing R2 files unchanged.
- Clearly identify Creem as the external payment processor.

## Operational checks before Google review

1. Preserve Cloudflare audit/Worker deployment logs and GitHub/Tag Manager
   history, inspect permissions, routes and DNS. Revoke any unexpected access and
   rotate exposed secrets without copying credentials into the repository.
2. Inspect and scan original Planner ZIP from R2 and Creem using a trusted local
   malware scanner, compare SHA-256 hashes, review nested archive content in an
   isolated environment. Do not claim the files are safe before inspection.
3. Configure Cloudflare Access with an MFA-capable identity provider for /admin,
   /api/admin, /api/marketing, /api/test-planner, preserving account/customer
   access. Verify both authorized and unauthorized access before enforcing.
4. Confirm private R2 bucket access and authenticated download authorization.
5. Review GTM template permissions and remote script destinations; do not
   restore GTM until verified. Confirm direct analytics in a controlled browser.
6. Validate the live release, payment handoff, signed webhook fulfillment,
   customer download and sales notifications without charging a real customer.
7. Only after all findings and Google warning investigation are resolved,
   request Google review. Do not request it as part of this release.
