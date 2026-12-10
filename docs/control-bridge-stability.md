# Operational stability — Preview only
The existing 30-minute scheduler remains the only scheduled Sheets reader.
Malformed or duplicate queue rows are isolated, other requests proceed.
Existing version-one review receipts for technical/duplicate cases receive one safe recheck; accepted writes are never replayed. Prior review receipts are retained in the replacement receipt history.
Exact native ID matches preserve existing records; duplicate/similar bookings and existing contacts with different metadata require review.
A metadata-only patch can use a real native revision or expected previous values for all changed fields. The native API still enforces the observed revision atomically. Never use guessed expected values or alter financial/confirmed/contact permission fields. 
Admin shows actual bridge cron success independently of legacy Sheets capture, presents plain-language exceptions, and folds technical/manual import tools. Visible status refreshes without triggering writes.
Cloudflare live execution and D1 content are not independently accessible from GitHub; CI tests are not proof of deployment or actual scheduled runs. No new paid service, permissions, migrations, public endpoint, or outgoing message.
