import { createServer } from 'node:http';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { domains, openStore, Problem } from './store.js';

const assets = new Map(
  [
    ['/', 'index.html', 'text/html'],
    ['/app.js', 'app.js', 'text/javascript'],
    ['/style.css', 'style.css', 'text/css'],
  ].map(([path, file, type]) => [
    path,
    { type, body: readFileSync(new URL('./public/' + file, import.meta.url)) },
  ]),
);
function config(env) {
  const users = JSON.parse(env.CMS_USERS || '[]');
  if (
    !Array.isArray(users) ||
    !users.length ||
    users.some(
      (u) =>
        !['author', 'reviewer', 'publisher'].includes(u.role) ||
        typeof u.name !== 'string' ||
        !/^[\w.-]{1,64}$/.test(u.name),
    ) ||
    new Set(users.map((u) => u.name)).size !== users.length
  )
    throw Error('Configure named CMS_USERS in .env');
  const keys = [env.CMS_READ_TOKEN, ...users.map((u) => u.token)];
  if (env.CMS_WEBHOOK_URL) {
    const url = new URL(env.CMS_WEBHOOK_URL);
    if (
      url.protocol !== 'https:' &&
      !(
        url.protocol === 'http:' &&
        ['127.0.0.1', 'localhost'].includes(url.hostname)
      )
    )
      throw Error('Webhook requires HTTPS');
    keys.push(env.CMS_WEBHOOK_SECRET);
  }
  if (
    keys.some((k) => typeof k !== 'string' || !/^[!-~]{32,256}$/.test(k)) ||
    new Set(keys).size !== keys.length
  )
    throw Error('Use distinct random secrets of at least 32 characters.');
  return users;
}
function matches(value, token) {
  const a = Buffer.from(value || ''),
    b = Buffer.from('Bearer ' + token);
  return a.length === b.length && timingSafeEqual(a, b);
}
async function payload(req) {
  const chunks = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > 131072) throw new Problem(413, 'Question too large.');
    chunks.push(part);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks));
    if (value && typeof value === 'object' && typeof value.action === 'string')
      return value;
  } catch {}
  throw new Problem(400, 'Expected a JSON action.');
}
async function notify(env, id, revision) {
  if (!env.CMS_WEBHOOK_URL) return 'disabled';
  const timestamp = String(Math.floor(Date.now() / 1000));
  const body = JSON.stringify({ event: randomUUID(), id, revision });
  const signature = createHmac('sha256', env.CMS_WEBHOOK_SECRET)
    .update(timestamp + '.' + body)
    .digest('hex');
  try {
    const res = await fetch(env.CMS_WEBHOOK_URL, {
      method: 'POST',
      redirect: 'error',
      body,
      headers: {
        'Content-Type': 'application/json',
        'X-Timestamp': timestamp,
        'X-Signature': signature,
      },
      signal: AbortSignal.timeout(4000),
    });
    await res.body?.cancel();
    return res.ok ? 'sent' : 'failed';
  } catch {
    return 'failed';
  }
}
export function createCMS(env, file) {
  const users = config(env);
  const store = openStore(file);
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    );
    const path = req.url;
    const get = req.method === 'GET';
    const send = (data, status = 200) => {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
      });
      res.end(JSON.stringify(data));
    };
    try {
      if (get && assets.has(path)) {
        const { type, body } = assets.get(path);
        res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' });
        return res.end(body);
      }
      const auth = req.headers.authorization;
      if (
        get &&
        path === '/export/CLF-C02' &&
        matches(auth, env.CMS_READ_TOKEN)
      )
        return send(store.feed());
      const user = users.find((u) => matches(auth, u.token));
      if (!user) throw new Problem(401, 'Check your editor access key.');
      if (get && path === '/api/items')
        return send({
          user: { name: user.name, role: user.role },
          domains,
          items: store.list(),
        });
      if (get && /^\/api\/items\/q\d+$/.test(path))
        return send(store.detail(path.split('/').pop()));
      if (req.method === 'POST' && path === '/api/items') {
        const data = await payload(req);
        const item = store.change(user, data);
        const webhook = ['publish', 'withdraw'].includes(data.action)
          ? await notify(env, item.id, item.revision)
          : null;
        return send({ item, webhook });
      }
      throw new Problem(404, 'Unknown route.');
    } catch (error) {
      if (error instanceof Problem)
        return send({ error: error.message }, error.status);
      console.error('CMS operation failed', error.code);
      send({ error: 'CMS operation failed.' }, 500);
    }
  });
  server.once('close', store.close);
  return server;
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  mkdirSync('data', { recursive: true, mode: 0o700 });
  const port = Number(process.env.CMS_PORT || 3002);
  createCMS(process.env, 'data/cms.sqlite').listen(port, '127.0.0.1', () =>
    console.log('Editorial desk at http://127.0.0.1:' + port),
  );
}
