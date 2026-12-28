Apply the shared [OnePickGame instructions](../AGENTS.md) before making or reviewing changes.

- Preserve availability, localized SEO, search crawler access, human view counting, member content, and existing statistics.
- Reuse internal image paths. Keep new still images at or below 150 KB each. Use existing content workflows without redeploying for data-only changes.
- Limit database reads and avoid duplicate requests. Keep static asset integrity checks and the Vercel fallback.
- Test locally first. Limit production checks to the relevant scope. Do not publish secrets, private data, or backups. Changes to billing, domains, or service availability require explicit authorization.
