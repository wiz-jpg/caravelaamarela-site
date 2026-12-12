# D1 usage — private Preview

The existing scheduler may continue to wake every 10 minutes; the Pages server suppresses repeat successful Zoho scans within 25 minutes, so normal automatic scans run about every 30 minutes. Failed runs retry on the next wake. Sheets remains every 30 minutes. This needs no scheduler redeploy. Manual refresh checks both sources, shares a two-minute cooldown, reports partial failures/queue backlog, and never invokes the separate ChatGPT contextual automation. The browser does not poll. It reloads overview on entry or return if stale (five minutes) and on changes. Private in-tab GET coalescing (30 seconds) is cleared on mutation and identity changes. No credentials, permissions, historical records, or production paths changed.

## Verification
Compare Cloudflare D1 rows read per UTC day and Query Insights for the Preview database before/after; do not claim a specific saving without actual metrics. Verify Zoho and Sheets last-success timestamps, manual refresh partial status and pending imports. If the limit is still approached, inspect the most expensive SQL with EXPLAIN QUERY PLAN and apply targeted indexes/migrations, not blanket indexes. Confirm that daily R2 backup remains verified. No paid plan enabled.

Manual refresh uses separate provider requests, avoiding the combined D1 per-invocation query ceiling. Each source shares its own cooldown across devices. The Zoho sync now uses D1 batch write metadata for inserted row counts and performs only one total mailbox count. No backfill window or source data is discarded.

Idle mail analysis is skipped only after a fully drained bounded analysis/review batch, unchanged indexed total, no newly inserted headers and a checkpoint less than six hours old. New indexed messages, incomplete batches, failures and checkpoint expiry force another scan. This retains historical catch-up. Work items now use exact linked mail IDs for normal workloads instead of fetching the whole review table.
