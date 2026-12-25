// Local-only bootstrap. Never print keys to build logs or replace existing files.
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
const secret = () => randomBytes(32).toString('hex');
const users = ['author', 'reviewer', 'publisher'].map((role) => ({
  name: 'local-' + role,
  role,
  token: secret(),
}));
writeFileSync(
  '.env',
  [
    'CMS_PORT=3002',
    "CMS_USERS='" + JSON.stringify(users) + "'",
    'CMS_READ_TOKEN=' + secret(),
    'CMS_WEBHOOK_SECRET=' + secret(),
    '# CMS_WEBHOOK_URL=http://127.0.0.1:3001/v1/cms/publish',
    '',
  ].join('\n'),
  { flag: 'wx', mode: 0o600 },
);
console.log(
  'Created apps/cms/.env with local role keys. Keep this file private.',
);
