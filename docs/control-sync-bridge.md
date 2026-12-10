# Private operational bridge
Uses the existing scheduled Sheets endpoint every 30 minutes. Configure Preview only:
CONTROL_GOOGLE_SERVICE_ACCOUNT_JSON secret and CONTROL_BRIDGE_SHEET_ID text.
Service account has reader access to the private QUEUE spreadsheet; no Google write access.
QUEUE columns: update_id (unique UUID), created_at (ISO UTC), kind, operation (create/patch), record_json, evidence_reference.
Never edit an already submitted update ID. Use a new UUID for a new request. For create, record.id is stable.
At most 4 new requests per execution; up to 2000 queue rows. Receipt persists in D1 even if the sheet row is removed.
Creates are validated, duplicate/ambiguous contacts skipped for review; no automatic confirmation, payment, contact approval, deletion or outbound email. Booking confirmed/sent_verified are downgraded to reported until human validation. Patches only non-sensitive metadata with exact native revision.
D1 remains authoritative; bridge uses same native validation and audit. No migration needed. Existing legacy Sheets mode runs only if bridge is not configured.
Actual Cloudflare secrets and scheduled execution must be verified via UI. GitHub CI does not prove a live Google connection. Do not copy real data to GitHub.
