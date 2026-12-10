# Caravela Control v4 — first operational increment (2026-12-10)

Branch feature/control-v4-operational, based on the private Preview branch. Do not merge to main. No credentials, real contacts, emails or commercial records are embedded. The private hostname remains unchanged and is deliberately hard-coded in existing authorization.

## Implemented
- Read-only review queue projection: exact same nonempty Zoho thread, later sent timestamp, exact recipient from outgoing header. Only needs_reply/interest may move to the separate "Com resposta enviada" queue. Confirmation/decline and uncertain metadata stay in review. No task is modified or deleted; a sent email is NOT proof of resolution. Both queues are paginated.
- Navigation and neutral, high-contrast stylesheet limited to the CRM page; existing modules/roles remain. Agenda reads native booking event and review dates, supports band/year filters and same-date warnings. Does not infer availability, reservations, travel or historic dates.
- Daily focus shows due follow-ups, undated negotiations and proven current contact windows; archive remains accessible.
- Tests for exact recipient/thread/time, missing or malformed metadata, no state writes and confirmation preservation.

## Not implemented or verified
- No authenticated D1/Cloudflare end-to-end testing here. CI and signed-in testing required before merging to the original Preview branch. The isolated branch hostname must NOT be added to the authorization allowlist or exposed to live data.
- Existing cron unchanged; screenshot shows automatic Zoho runs, not evidence that every thread is complete. Outbound threadId can be absent or inconsistent; never guess a match.
- No automatic semantic interpretation, case-specific reply resolution, direct email deep link, native operational backup/restore, roster availability, standalone meetings, finance reconciliation or strategic-network migration in this increment. Google Sheets remains optional.
- No production deploy, emails, migrations, data cleanup or costs authorized by this change.

## Acceptance
1. Run existing CI and new SQL tests; inspect both queues; test later incoming message, ambiguous recipients, confirmed/declined signal and no thread metadata. Verify counts/permissions.
2. On original protected Preview only after review, compare task counts, open both queues, confirm real examples by reading original Zoho conversation; do not close tasks automatically.
3. Check keyboard navigation, small screen, agenda filters and warnings, active booking edits and previous modules. Compare records before/after; confirm no writes on page load.
4. Roll back using a revert commit if regressions occur; retain immutable events and backups.

## Second increment
- Grouped outgoing metadata once per queue query, avoiding a repeated scan for every task. Exact recipient and nonempty thread still required.
- Native agenda with dated commitments, inclusive unavailability ranges, optional named person, status and optimistic revisions. No schema migration: append-only crm_agenda_v1 events. Agenda and partnership events included in private native export. Same-day and overlapping blocked dates are warnings, not automated refusals.
- Explicit network role, project beneficiary, priority and goal for artist/partner contacts; no bulk classification or permission changes.
- Collapsible advanced booking/contact fields; existing values preserved. Dashboard now separates verified sent proposals awaiting reply from due actions and reads recorded finance movements.
- No live data reconciled or entered by this commit; confirm real dates and partners in authenticated Preview. Automated R2 backup of native events and external opportunity verification remain separate work.
