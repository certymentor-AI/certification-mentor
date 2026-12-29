# CertyMentor CMS

Payload runs separately from the learner frontend on [localhost port 3002](http://127.0.0.1:3002/admin). It manages the certification catalog, curriculum, study resources, landing pages and question bank in PostgreSQL. The frontend still uses the offline manifest.

## Local setup

Use Node 24 and pnpm from the monorepo root. Set up a dedicated PostgreSQL database named `certymentor_payload` owned by the `certymentor_cms` login. With the local Docker database already running, create it once with

```sh
docker exec certymentor-postgres-1 createdb -U postgres -O certymentor_cms certymentor_payload
```

Set CERTYMENTOR_CMS_PASSWORD in your shell or the root .env, or configure PAYLOAD_DATABASE_URL in apps/cms/.env. Use an empty development database. Payload pushes its schema in development and must never target the Strapi or backend database.

```sh
pnpm install --frozen-lockfile
pnpm --filter cms setup
pnpm --filter cms seed
pnpm --filter cms build
pnpm --filter cms start
```

Setup appends missing local values and keeps existing tokens. The seed command validates the checked-in CLF-C02 manifest and imports missing question codes as published. It skips existing codes. It does not transfer Strapi or SQLite user accounts, drafts, revisions or changes made outside the manifest. Back up any separate content before switching.

Use `pnpm --filter cms dev:cms` for development, `pnpm --filter cms typecheck` and `pnpm --filter cms test` for checks. Before deploying beyond localhost, prepare PostgreSQL migrations, email delivery and backups. Email delivery is disabled locally and Payload logs messages to the server console.

## Launch safeguards

The Editor role retains the database value `author`. Support staff cannot read editorial collections. Existing publishers may release cleared questions and lessons. Admins manage staff and inspect the append-only Audit log. Staff deletion and self-demotion are blocked.

Question and material approvals start on hold, including older approvals. An admin enters an editorial note and chooses **Lift hold** to authorize a separate **Publish** action. Editing or returning the revision resets clearance. Previous live snapshots remain available.

Solo approval defaults to off. The sole administrator can create an Approval policy with a reason, expiry within 30 days and a fresh authenticator code. Configure a dedicated random Base32 secret (at least 32 characters) in the authenticator and the CMS secret store as `CMS_SOLO_TOTP_SECRET`. Never commit this value. A policy with Enable unchecked disables the exception. Adding a staff member invalidates solo approval. Expired exceptions require returning pending work for independent review. This second factor protects enabling the exception only.

Before upgrading, take a PostgreSQL custom-format backup and restore it to an isolated database ending in `_review`. With webhooks disabled, run `pnpm --filter cms exec payload run test/safeguards.ts` on a disposable copy with one administrator. It creates another staff account. Run the content-model integration test separately. After schema upgrade verify question counts, held approvals and export equality.

## CLF-C02 curriculum review

After seeding, run `pnpm --filter cms exec payload run review-clf-c02.ts` to restore missing task 2.2 in existing installations and submit the 36 original assignments for independent review. The command uses a single transaction and skips previously edited questions. It preserves published questions and rewards. The proposed revision of q276 includes an answer correction. Check q464's retrieval assumptions before approval.

Open **Review queue → Questions**. Compare the proposed task and topic with the published version, check the answer and source, then approve or return with a note. Publishers release approved revisions.

## Content model

For an existing Payload installation, stop the CMS and back up PostgreSQL before running the seed command in development. The initial model upgrade links previously unassigned questions and their revisions to CLF-C02. It preserves the published JSON and flags inconsistent task mappings. Rerunning the seed skips existing catalog entries, materials, pages and question codes.

Admins and publishers manage the catalog, curriculum and website. Authors can create questions and study materials. Reviewers assess submitted revisions. The first release uses the following editing order.

1. Create a certification with a stable slug and unique exam code. Planned tracks appear in the catalog. Available tracks require an internal study path.
2. Create topics for that certification. Add numbered domains, weights and task statements. A topic can belong to multiple domains within one exam.
3. Link study materials to topics. The seed references existing offline cheat sheets and diagrams by resource key. Use lesson bodies for Markdown text.
4. Start with a prompt and save it at any point. The studio assigns an ID. Select the certification, domain, topic and task before review. Find mapping issues in the review queue. Correct flagged tasks before submitting. Until republished, the previous release stays online.
5. Set whole reward points per question. Zero means disabled. Only publishing changes the live reward. This field configures points, with learner awards and deduplication reserved for the backend.
6. Edit the home and catalog landing pages, order their certification lists, edit the steps and optional sample, then publish. Page drafts stay private.

Server-only exports require the CMS read token. GET /export/{examCode} returns released question rows with rewardPoints next to question. GET /export/curriculum/{examCode} returns domains, topics and published materials. GET /export/pages/{slug} returns a published landing page with its catalog. The current backend consumes the CLF-C02 question export only. Additional learner routes and rendering remain separate work.

To run the integration test, seed a disposable local database ending in _review, point PAYLOAD_DATABASE_URL there, disable webhooks and run pnpm --filter cms exec payload run test/content-model.ts. The test creates a separate examination and exercises cross-exam checks and reward publication.

## Review workflow

Register the first administrator on localhost. Under Users create a separate reviewer. Only admins can manage staff accounts. Open the dashboard for live counts, recent study materials and the review queue. Choose Classic 3D or Modern Outline in Settings. Use the sun or moon button in the navigation footer to switch between light and dark mode with either theme.

1. **New question** opens a prompt and editable choices. Mark one or several correct answers. Choose **Save draft** or Ctrl/Cmd+S. Before review, complete the curriculum, choices, explanation and HTTPS source. Use **Open preview** to try the question.
2. **New material** supports an article with rich text, links, local images and Markdown storage. Pick the certification and at least one topic. Articles receive a permanent identifier automatically. For an existing diagram or cheat sheet, select its name instead of entering the filename. Edit the existing record to change a resource already linked to that exam.
3. **Send to review** saves any edits and submits the saved revision. A separate reviewer can approve or return with a note. The publisher releases the reviewed version or withdraws it. A previous release stays online until publication or withdrawal.
4. Use **History** to inspect previous revisions. Images are private to signed-in CMS staff. Back up apps/cms/data/media alongside PostgreSQL. Learner-side article and media rendering remain a separate integration.

Payload keeps up to 100 versions per question. Restoring a version from the draft or published stage creates a draft that must pass review again. Questions cannot be deleted through the API.

## Backend connection

Set CMS_API_URL in the [backend](../../docs/BACKEND.md) to `http://127.0.0.1:3002/export/CLF-C02`. Share CMS_READ_TOKEN only with the backend. For cache invalidation, configure CMS_WEBHOOK_URL to the backend's /v1/cms/publish endpoint and share a separate CMS_WEBHOOK_SECRET. Use HTTPS outside localhost. A failed notification leaves the release intact until the backend cache refreshes.
