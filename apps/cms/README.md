# CertyMentor CMS

Payload runs separately from the learner frontend on [localhost port 3002](http://127.0.0.1:3002/admin). Its Question Bank collection manages CLF-C02 questions in PostgreSQL. The frontend still uses the offline manifest.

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

## Review workflow

Register the first administrator on localhost. Under Users create a separate reviewer. Only admins can manage staff accounts. Go to Question Bank and choose an Action in the sidebar before saving.

1. An author chooses **save** to create a draft. Use a unique code like q491. Options are JSON objects with id and text inside an array. Set the answer selection and explanations, and provide an HTTPS citation.
2. After saving content, choose **submit** separately. Only the save action edits question text.
3. A reviewer chooses **approve** or **return** with a note. Even an administrator cannot approve their own edits.
4. A publisher chooses **publish** or **withdraw**. The latest published copy stays online during review.

Payload keeps up to 100 versions per question. Restoring a version from the draft or published stage creates a draft that must pass review again. Questions cannot be deleted through the API.

## Backend connection

Set CMS_API_URL in the [backend](../../docs/BACKEND.md) to `http://127.0.0.1:3002/export/CLF-C02`. Share CMS_READ_TOKEN only with the backend. For cache invalidation, configure CMS_WEBHOOK_URL to the backend's /v1/cms/publish endpoint and share a separate CMS_WEBHOOK_SECRET. Use HTTPS outside localhost. A failed notification leaves the release intact until the backend cache refreshes.
