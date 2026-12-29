Apply the shared [OnePickGame instructions](../AGENTS.md) before making or reviewing changes.

- Preserve availability, localized SEO, search crawler access, human view counting, member content, and existing statistics.
- Reuse internal image paths. Keep new still images at or below 150 KB each. Use existing content workflows without redeploying for data-only changes.
- For newly collected public AI-managed images (including generated stills, covers and blog images), follow AGENTS.md and use scripts/ai-images-r2.cjs. Publish only verified WebP files up to 150,000 bytes via the dedicated R2 bucket and https://images.onepickgame.com/. Stop on missing access, failed integrity or CORS checks. Never guess URLs or silently switch providers. Reuse existing links and keep direct and member uploads, IDs, order and statistics unchanged.
- Follow the Supabase log guidance in AGENTS.md. For usage, read organization Usage totals (Log Query vs Log Ingest) and prior findings. For bots, start with Cloudflare or Vercel request and block counts. For deploys, check status first.
- Only scan raw logs for an unresolved question. Start with one service and 5–15 minutes around the event, filtering by time, route and status before querying. LIMIT alone may still scan a large volume. Reuse results, avoid polling and broad rescans, and widen only as needed. Hand off the time zone, window, filters and anonymized counts. Keep error and security logging enabled.
- Limit database reads and avoid duplicate requests. Keep static asset integrity checks and the Vercel fallback.
- Test locally first. Limit production checks to the relevant scope. Do not publish secrets, private data, or backups. Changes to billing, domains, or service availability require explicit authorization.

- Blog images must be at most 150,000 bytes. Keep manual blog uploads in the editor. For offline editor preparation run `node scripts/prepare-blog-images.cjs OUT FILE...` before uploading through the editor. Verify the saved size and readability. Never upload an oversized fallback.
