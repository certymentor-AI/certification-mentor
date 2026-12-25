import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, appendFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
const read = (file) =>
  existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {};
const local = read('.env'),
  root = read('../../.env');
const secret = () => randomBytes(32).toString('hex');
const password =
  process.env.CERTYMENTOR_CMS_PASSWORD ||
  local.DATABASE_PASSWORD ||
  root.CERTYMENTOR_CMS_PASSWORD;
const port =
  process.env.CERTYMENTOR_DB_PORT ||
  local.DATABASE_PORT ||
  root.CERTYMENTOR_DB_PORT ||
  '5432';
if (!password && !local.PAYLOAD_DATABASE_URL)
  throw Error('Set CERTYMENTOR_CMS_PASSWORD or PAYLOAD_DATABASE_URL first.');
const defaults = {
  PAYLOAD_DATABASE_URL:
    'postgresql://certymentor_cms:' +
    encodeURIComponent(password) +
    '@127.0.0.1:' +
    port +
    '/certymentor_payload',
  PAYLOAD_SECRET: secret(),
  CMS_READ_TOKEN: secret(),
  CMS_WEBHOOK_SECRET: secret(),
};
const missing = Object.entries(defaults).filter(([k]) => !(k in local));
if (missing.length)
  appendFileSync(
    '.env',
    '\n' + missing.map(([k, v]) => k + '=' + v).join('\n') + '\n',
    { mode: 0o600 },
  );
console.log('Payload settings ready. Existing secrets preserved.');
