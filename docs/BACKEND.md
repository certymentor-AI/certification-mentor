# Certification Mentor backend design

Run NestJS as an independent service in the existing pnpm workspace. Keep the Next.js app's offline study path and developer-only Ollama route intact. Browser login and sync UI are separate integration work.

## Trust boundaries

The browser signs in with an external OIDC provider using authorization code + PKCE. Send an access token with an API-specific audience in Authorization Bearer. Verify signature against configured JWKS, issuer, audience, expiry and subject. Only the configured frontend origin gets CORS access. Limit each subject in Redis. Health and the signed CMS webhook have separate access rules.

## Learner data

Use PostgreSQL with a transaction-local learner identity and forced row-level security. Key each snapshot by issuer, subject, certification and record kind. Store aws_learning_v1 and aws_exam_stats independently using the existing JSON shapes. Store only explicitly saved BOMMA notes, never chat logs by default. GET returns revision zero for missing records. PUT replaces a snapshot only at the expected revision. On 409 re-read and reconcile before retrying. These are self-reported study statistics, unsuitable for issuing credentials.

## Content and AI

Start with the checked-in certification catalog and the verified CLF-C02 practice manifest. When a CMS is configured, read its published export with a server-only token, filter for verified questions with citations and cache in Redis. Rotate the cache generation on signed publish events so a concurrent old fetch cannot repopulate the current generation. Keep catalog-only tracks unavailable.

Relay one bounded prompt to an OpenAI-compatible chat completion service using server credentials. Reserve a conservative daily token allowance in Redis before streaming SSE. Abort on disconnect or timeout. Do not include learner records automatically. Disable unconfigured integrations and fail closed on authentication or quota outages.
