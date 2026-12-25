# Certification Mentor backend design

Run NestJS as an independent service in the existing pnpm workspace. Keep the Next.js app's offline study path and developer-only Ollama route intact. Browser login and sync UI are separate integration work.

## Trust boundaries

The browser signs in with an external OIDC provider using authorization code + PKCE. Send an access token with an API-specific audience in Authorization Bearer. Verify signature against configured JWKS, issuer, audience, expiry and subject. Only the configured frontend origin gets CORS access. Limit each subject in Redis. Health and the signed CMS webhook have separate access rules.

## Learner data

Use PostgreSQL with a transaction-local learner identity and forced row-level security. Key each snapshot by issuer, subject, certification and record kind. Store aws_learning_v1 and aws_exam_stats independently using the existing JSON shapes. Store only explicitly saved BOMMA notes, never chat logs by default. GET returns revision zero for missing records. PUT replaces a snapshot only at the expected revision. On 409 re-read and reconcile before retrying. These are self-reported study statistics, unsuitable for issuing credentials.

## Content and AI

Start with the checked-in certification catalog and the verified CLF-C02 practice manifest. When a CMS is configured, read its published export with a server-only token, filter for verified questions with citations and cache in Redis. Rotate the cache generation on signed publish events so a concurrent old fetch cannot repopulate the current generation. Keep catalog-only tracks unavailable.

Relay one bounded prompt to an OpenAI-compatible chat completion service using server credentials. Reserve a conservative daily token allowance in Redis before streaming SSE. Abort on disconnect or timeout. Do not include learner records automatically. Disable unconfigured integrations and fail closed on authentication or quota outages.

## Run from the workspace root

Use Node 22.14+ or 24 and the pinned pnpm version. Provision PostgreSQL, Redis and an OIDC application with an API audience. Copy `apps/backend/.env.example` to `apps/backend/.env` and replace the placeholders. Use the exact issuer and its trusted JWKS endpoint. Use TLS for hosted providers, including PostgreSQL and Redis. Keep secrets out of Git.

Apply the schema as the migration owner. Use a separate runtime role without superuser or BYPASSRLS privileges. The example assumes an existing login called mentor_app.

```sh
pnpm install --frozen-lockfile
psql "$MIGRATION_DATABASE_URL" -v ON_ERROR_STOP=1 -f apps/backend/schema.sql
psql "$MIGRATION_DATABASE_URL" -c 'GRANT SELECT, INSERT, UPDATE ON learner_records TO mentor_app'
pnpm --filter backend dev:api
```

Run `pnpm --filter backend build` and `pnpm --filter backend start` for compiled code. Include the frontend's src/data directory alongside the backend at runtime. Start the frontend independently with the usual root dev command. Run `pnpm --filter backend test` for local HTTP tests with PGlite, a Redis test double and local JWKS, CMS and chat fixtures.

## HTTP contract

Use JSON bodies up to 128 KiB. All learner endpoints require a signed RS256 or ES256 access token with sub and exp. Each learner has 120 requests per UTC minute. Terminate HTTPS and limit unauthenticated traffic at the ingress.

| Method and path | Purpose |
| --- | --- |
| GET /health | Public process liveness only |
| GET /v1/certifications | Catalog, including planned tracks |
| GET /v1/certifications/CLF-C02/curriculum | Taxonomy, cheatSheets and verified practiceQuestions |
| GET or PUT /v1/me/CLF-C02/progress | Guided learning, including retries |
| GET or PUT /v1/me/CLF-C02/exam-stats | Simulator totals and incorrectIds |
| GET or PUT /v1/me/CLF-C02/memory | Up to 20 learner notes of 500 characters each |
| POST /v1/bomma/chat | Send a message of up to 4,000 characters and consume the upstream chat completion SSE format |
| POST /v1/cms/publish | Signed CMS cache invalidation |

GET and PUT return revision, data and updatedAt. PUT bodies for initial saves follow these examples. Use the returned revision on the next write. Reset with empty values at the current revision.

```json
{"revision":0,"data":{"version":1,"topics":{"1:aws-caf":{"attempts":1,"correctFirstAttempt":0,"answeredIds":["q6"],"retryIds":["q6"]}}}}
```
```json
{"revision":0,"data":{"totalAppeared":1,"correct":0,"incorrectIds":["q6"]}}
```
```json
{"revision":0,"data":{"notes":["Review AWS CAF perspectives"]}}
```

Chat accepts `{"message":"Explain AWS CAF"}`. Configure all three LLM settings to enable it. Each UTC day allows 50,000 estimated token units per learner. Each request reserves UTF-8 prompt bytes plus 128 for framing and 512 for output. Failed calls also consume reservations. This budget is an estimate, not provider billing data.

The optional Strapi export URL (`CMS_API_URL`, path `/export/CLF-C02`) must return an array of rows for CLF-C02. Each row wraps a practiceQuestions entry from the learning manifest under question. Include status, verificationStatus and citationUrl. Only published, verified entries with matching HTTPS citations and known domain/topic pairs enter the five-minute cache. No CMS is needed for the checked-in manifest. See the [CMS setup and publishing workflow](../apps/cms/README.md).

For publish events send JSON, X-Timestamp (Unix seconds within five minutes) and X-Signature (lowercase hex HMAC-SHA256 over the timestamp, a period and the exact body bytes using CMS_WEBHOOK_SECRET). Use a unique event ID in each body. A successful event returns 204. Replays return 401.
