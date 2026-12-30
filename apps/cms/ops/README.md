# Staff recovery and backups

Run commands in apps/cms from a private PowerShell terminal with Docker Desktop running. Keep the CMS on loopback. Never put keys, codes, tickets or passwords in Git, chat, screenshots or transcripts.

## Upgrade a local installation

1. Stop the local CMS. For a **new** key store only, run `node ops/backup.mjs init`. Never regenerate lost keys to open existing backups. Keep the runtime directory `$HOME\.certymentor-keys` restricted to the service account. Before any upgrade, take and verify an encrypted backup.
2. For a pre-MFA database only, run the following once. It aborts on retired roles. Decide individually which accounts should become Editors before retrying. It keeps the existing admin and author IDs, adds active status, clears old sessions and records the migration. Payload's local development schema sync creates the private factor table. Never use development schema sync against a hosted database.

```powershell
Get-Content -Raw ops/staff.sql | docker exec -i certymentor-postgres-1 psql -v ON_ERROR_STOP=1 -U postgres -d certymentor_payload
if ($LASTEXITCODE) { throw 'Migration stopped' }
pnpm.cmd exec payload run ops/schema.ts
pnpm.cmd run build
pnpm.cmd start
```

3. At http://127.0.0.1:3002/admin/login enter email and password, then choose **Continue**. The first time, scan the QR code or enter the time-based key manually. Enter the six digits from your phone and choose **Verify and connect**. Save all ten recovery codes privately, confirm, then open the dashboard. First enrollment relies on the existing password, so complete it privately before opening access. For subsequent sign-ins use a fresh code or one unused recovery code. A failed setup requires saving the codes for the setup that actually succeeds.
4. Create an Editor under Users. Use a separate browser profile to enroll it. Try creating a disposable question as Editor, submit it and confirm self-approval fails. Approve as Admin, leave it held. Reverse the roles with another draft. Verify Editor cannot manage staff or clear a hold. Check Audit as Admin. Do not lift any existing holds.

## If a sign-in code fails

Use the CertyMentor CMS entry from the setup you completed. Check automatic time on the phone and server. Wait for a new six-digit code and enter it promptly. A returning login allows the previous unused code only during the first five seconds of a new 30-second interval. Enrollment and solo approval require the current code. A code already accepted cannot be used again. If needed, use **Use a recovery code**. Do not share screenshots of the setup page or codes.

## If both the device and recovery codes are lost

Verify identity outside the CMS. Use server shell access with the CMS database credentials and runtime keys. Confirm the numeric user ID in Users or with the read-only command below. This operation leaves the account password unchanged. Use a private terminal with recording disabled. No web reset endpoint exists for MFA.

```powershell
docker exec certymentor-postgres-1 psql -U postgres -d certymentor_payload -c "select id,email,role,active from users;"
$env:CM_RESET_ID = Read-Host 'Verified staff ID'
$env:CM_RESET_REASON = Read-Host 'Incident reason without secrets'
$env:NODE_ENV = 'production'
try { pnpm.cmd exec payload run ops/reset-staff.ts }
finally { Remove-Item Env:CM_RESET_ID,Env:CM_RESET_REASON,Env:NODE_ENV }
```

Use the single-use ticket within 15 minutes on **Reset your authenticator** after entering the password. Scan the new QR code, verify it and save the replacement codes. An expired ticket requires repeating the command. Existing sessions, old factors and recovery codes are revoked. An admin reset disables solo approval. Check Audit for **Server MFA reset** with server operator, host, target and reason, then **Authenticator enrolled**. Close the terminal. If the vault or server was compromised, isolate it and rotate affected credentials before restoring service.

## Local backup drill

Run `node ops/backup.mjs backup` for a manual snapshot. Keep `node ops/backup.mjs watch` running in a separate terminal for daily backups at 02:00 IST with 15-minute checks and retry while running. Restart after reboot. Local retention is 30 days. This test worker uses Docker, PostgreSQL 17, two sequential database dumps and data/media. Pause writes for a consistent cross-service snapshot. Designed for small local data only, with a 256 MiB subprocess buffer. Local mail and status files are in `$HOME\.certymentor-test-mail`. No email leaves the machine.

Keep an independent encrypted password-manager or offline vault copy of **both** binary keys, separate from archives and the server. The local staging folder is `$HOME\Documents\CertyMentor-Recovery`. Transfer it securely and verify both files after retrieval. The same machine is a single failure domain. Store app configuration and database credentials separately or reissue them during recovery.

On a clean local PostgreSQL 17 container, put the saved backup.key in a private directory and supply the encrypted file. This command creates empty databases from template0. Use a new prefix each time. It never replaces existing databases.

```powershell
$env:CM_KEY_DIR = "$HOME\Documents\CertyMentor-Recovery"
$archive = Get-ChildItem "$HOME\.certymentor-test-storage\cm-*.enc" | Sort-Object Name -Descending | Select-Object -First 1
try { node ops/backup.mjs restore $archive.FullName cm_drill_review }
finally { Remove-Item Env:CM_KEY_DIR }
docker exec certymentor-postgres-1 psql -U postgres -d cm_drill_review_cms_review -c "select count(live),count(*) filter(where stage='approved' and release_cleared is not true) as held from questions;"
```

Check both databases, audit history, the restored media directory and a test sign-in using the saved mfa.key. A database restore needs only backup.key. MFA sign-in needs mfa.key. For actual recovery, provision application roles and grants, restore media to data/media, rotate application secrets and invalidate sessions and stale reset tickets before reopening. Reconcile consumed recovery codes and staff changes since the last snapshot. Treat test copies as private and remove them after verification.

## Before production

Off-server storage and real notifications are pending. Set up an independent secret vault with recovery access, private versioned object storage with retention and scoped upload credentials (separate restore credentials), a verified mail sender with SMTP host, port, username, password or API key and alert recipient, plus an always-on scheduler and missed-run monitor. Implement and test external upload, download, restore and alert delivery before relying on them. No provider is connected by this local worker.

## Local verification record

The local drill restored archive cm-1798568776322.enc to new template0 databases using the separately saved backup key. All 38 Payload tables matched by row count and sorted row fingerprints. Both source and restored copies had 490 live questions, 36 held approvals, zero clearances and one migration audit event. The application database had no user tables and media was empty. The legacy Strapi database and archived SQLite files are outside this Payload backup. Five temporary authenticator records decrypted with the saved MFA key in a separate check. A failed dump generated a local .eml. External recovery and delivery remain unverified.

To repeat the role tests, create an isolated local clone ending in _review with no outbound webhooks and separate session credentials. Use that same database for a temporary Next server on 127.0.0.1 port 43017 and the test runner. Run `pnpm.cmd exec payload run test/staff-api.ts` from apps/cms. It creates test accounts, edits disposable content and invokes the same transactional recovery routine as the operator command. Destroy the disposable copy after testing.
