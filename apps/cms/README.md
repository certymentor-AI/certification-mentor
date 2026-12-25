# CertyMentor CMS

Strapi 5 Community runs the admin panel, staff accounts, permissions and PostgreSQL storage. The local Question Bank plugin handles CLF-C02 review, revision history and the [NestJS export](../../docs/BACKEND.md). The browser's offline manifest remains separate.

## Local setup

Use Node 22.14+ (22.x) or 24.x and pnpm. Start a dedicated PostgreSQL database called `certymentor_cms` owned by the login `certymentor_cms` on localhost port 5432. Use a separate database from the backend because Strapi manages its own schema.

Set `CERTYMENTOR_CMS_PASSWORD` in the shell or root .env. From the repository root run

```sh
pnpm install --frozen-lockfile
pnpm --filter cms setup
pnpm --filter cms build
pnpm --filter cms start
```

Setup adds missing secrets in apps/cms/.env and preserves existing values. Adjust DATABASE_HOST, DATABASE_PORT, DATABASE_USERNAME, DATABASE_PASSWORD, DATABASE_NAME and CMS_PORT there if needed. Use `pnpm --filter cms dev:cms` for development and `pnpm --filter cms test` for tests.

Open [Strapi admin](http://127.0.0.1:1337/admin) on the configured CMS_PORT (older installs may use [3002](http://127.0.0.1:3002/admin)). Register the first administrator locally before exposing the service. Open **Question Bank** in the sidebar. In Settings, grant admin roles the editorial plugin permissions and invite staff. Old CMS_USERS access keys no longer provide access.

## Migration and review

Back up the old database and stop its server first. On first startup with an empty question table, the plugin reads apps/cms/data/cms.sqlite in read-only mode, including drafts, published copies and recorded history. Without that file it imports the frontend learning manifest. Keep the frontend CLF-C02 manifest available at runtime for domain validation. Subsequent starts keep the PostgreSQL records. Back up PostgreSQL for ongoing edits.

- Authors save drafts, restore revisions into new drafts and submit for review.
- Reviewers approve or return work with a note. A different account must approve the author's changes, even for super admins.
- Publishers release approved revisions or withdraw live questions. Drafts leave the last published version online.

## Backend connection

Set CMS_API_URL in the backend to `http://127.0.0.1:1337/export/CLF-C02` using the active port. Copy CMS_READ_TOKEN to the backend only. To invalidate cached content on publication and withdrawal, configure CMS_WEBHOOK_URL in the CMS to point to the backend's /v1/cms/publish and share CMS_WEBHOOK_SECRET between the two services. Use HTTPS outside localhost. Webhook failure leaves the release intact and the backend refreshes when its cache expires.
