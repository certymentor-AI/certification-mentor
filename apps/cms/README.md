# CertyMentor editorial desk

The CMS is a private, single-instance Node application for the CLF-C02 question bank. It shares the frontend's taxonomy and exports to the [NestJS service](../../docs/BACKEND.md). It does not edit the checked-in offline files.

## Local setup

Run from the repository root on Node 22.14+ or 24. The CMS uses the built-in SQLite driver and has no external runtime dependencies.

```sh
cd apps/cms
node init.js
node --env-file=.env server.js
```

Open http://127.0.0.1:3002. Sign in with one token from the generated CMS_USERS array in apps/cms/.env. The setup command creates fresh local author, reviewer and publisher keys. It refuses to overwrite an existing file. Sign out to change roles. The page holds the key in memory only.

On first startup the app imports the verified practice manifest into data/cms.sqlite. Restarting preserves drafts and withdrawals. Back up the database using SQLite backup tooling or copy the data directory while the server is stopped. Do not mount the same database in multiple instances.

## Publishing

1. An author selects **New question** or edits a question, saves the draft, then submits it for review. A prior published version stays online. Save changes before submitting.
2. A reviewer checks answers, explanations, task mapping and the HTTPS citation. Approve to mark the revision verified or request changes with a note.
3. A publisher releases the approved revision or withdraws an existing live copy. A withdrawal does not erase the working draft. The activity list records actors, notes, revisions and UTC timestamps. Refresh to see other editors' changes. Stale writes return HTTP 409.

Existing domain and topic definitions come from the manifest. Legacy task codes are retained when unchanged. New entries use the selected domain's task list. The CMS does not author media or add certifications.

## Connect the API

In apps/backend/.env set CMS_API_URL=http://127.0.0.1:3002/export/CLF-C02 and copy only CMS_READ_TOKEN and CMS_WEBHOOK_SECRET from the CMS configuration. Uncomment CMS_WEBHOOK_URL in apps/cms/.env. Restart both services. The read token grants only the published export. Each publication or withdrawal sends a signed event to the backend. If delivery fails, the database change stands and the backend cache expires within five minutes. The editor displays the notification outcome.

The learner interface currently reads static files. Changes reach clients using the backend curriculum endpoint. Browser integration for the offline app is separate.

## Operation

Keep this loopback service private. For a shared deployment, place a TLS reverse proxy with SSO, MFA, access restrictions and request limits in front of it. Replace the example local identities with individual names and random tokens. Assign one role per person. Rotate or revoke a key by changing CMS_USERS and restarting. Keep separate service secrets of at least 32 random characters. Never expose editor credentials to learners.

Run `node --test test/*.test.js` in this folder for storage, role, validation, export and webhook tests. The tests use temporary databases.
