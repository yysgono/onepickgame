Apply the shared [OnePickGame instructions](../AGENTS.md) before making or reviewing changes.

- Preserve availability, localized SEO, search crawler access, human view counting, member content, and existing statistics.
- Reuse internal image paths. Keep new still images at or below 150 KB each. Use existing content workflows without redeploying for data-only changes.
- For newly collected public AI-managed images, follow AGENTS.md and prefer the free Cloudflare Pages mirror under `public/images/ai/`. Batch one authorized deployment, verify both copies, and store the www URL. Keep direct uploads on Supabase and preserve IDs and statistics when mixing sources.
- Follow the Supabase log guidance in AGENTS.md. For usage, read organization Usage totals (Log Query vs Log Ingest) and prior findings. For bots, start with Cloudflare or Vercel request and block counts. For deploys, check status first.
- Only scan raw logs for an unresolved question. Start with one service and 5–15 minutes around the event, filtering by time, route and status before querying. LIMIT alone may still scan a large volume. Reuse results, avoid polling and broad rescans, and widen only as needed. Hand off the time zone, window, filters and anonymized counts. Keep error and security logging enabled.
- Limit database reads and avoid duplicate requests. Keep static asset integrity checks and the Vercel fallback.
- Test locally first. Limit production checks to the relevant scope. Do not publish secrets, private data, or backups. Changes to billing, domains, or service availability require explicit authorization.

- Blog images must be at most 150,000 bytes. Use the blog editor or run `node scripts/prepare-blog-images.cjs OUT FILE...` before a direct upload. Verify the saved size and readability. Never upload an oversized fallback.
