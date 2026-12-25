// Run from apps/cms. Preserve existing read and webhook tokens during migration.
const { randomBytes } = require('node:crypto');
const { existsSync, readFileSync, appendFileSync } = require('node:fs');
const { parseEnv } = require('node:util');
const read = (file) =>
  existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {};
const local = read('.env');
const root = read('../../.env');
const secret = () => randomBytes(32).toString('hex');
const vars = {
  DATABASE_PASSWORD:
    local.DATABASE_PASSWORD ||
    process.env.CERTYMENTOR_CMS_PASSWORD ||
    root.CERTYMENTOR_CMS_PASSWORD,
  DATABASE_PORT:
    process.env.CERTYMENTOR_DB_PORT || root.CERTYMENTOR_DB_PORT || '5432',
  CMS_PORT: '1337',
  APP_KEYS: Array.from({ length: 4 }, secret).join(','),
  ADMIN_JWT_SECRET: secret(),
  API_TOKEN_SALT: secret(),
  TRANSFER_TOKEN_SALT: secret(),
  ENCRYPTION_KEY: secret(),
  CMS_READ_TOKEN: secret(),
  CMS_WEBHOOK_SECRET: secret(),
};
if (!vars.DATABASE_PASSWORD)
  throw Error(
    'Set CERTYMENTOR_CMS_PASSWORD or initialize the root Docker .env first.',
  );
const missing = Object.entries(vars).filter(([key]) => !(key in local));
if (missing.length) {
  const lines = missing.map(
    ([key, value]) => key + '=' + JSON.stringify(value),
  );
  appendFileSync('.env', '\n' + lines.join('\n') + '\n', { mode: 0o600 });
}
console.log('Strapi environment ready. Existing settings preserved.');
