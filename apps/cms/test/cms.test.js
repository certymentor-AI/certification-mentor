import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHmac, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCMS } from '../server.js';
import { openStore } from '../store.js';
const secret = () => randomBytes(32).toString('hex');
const author = { name: 'alex', role: 'author', token: secret() };
const reviewer = { name: 'riley', role: 'reviewer', token: secret() };
const publisher = { name: 'pat', role: 'publisher', token: secret() };
const env = {
  CMS_READ_TOKEN: secret(),
  CMS_USERS: JSON.stringify([author, reviewer, publisher]),
  CMS_WEBHOOK_SECRET: secret(),
};
test('rejects missing and reused keys', () => {
  assert.throws(() => createCMS({}, ':memory:'));
  assert.throws(() =>
    createCMS({ ...env, CMS_READ_TOKEN: author.token }, ':memory:'),
  );
});
test('round trips the manifest through validation and preserves drafts across restarts', () => {
  const dir = mkdtempSync(join(tmpdir(), 'editor-'));
  const file = join(dir, 'bank.sqlite');
  const db = openStore(file);
  const rows = db.feed();
  assert.ok(rows.length);
  for (const { question } of rows) {
    const draft = db.change(author, {
      action: 'save',
      id: question.id,
      revision: 1,
      question,
    });
    assert.equal(draft.stage, 'draft');
  }
  db.close();
  const reopened = openStore(file);
  assert.deepEqual(reopened.feed(), rows);
  assert.equal(reopened.detail(rows[0].question.id).revision, 2);
  reopened.close();
  rmSync(dir, { recursive: true });
});
test('permissions, stale writes and publishing workflow', () => {
  const db = openStore(':memory:');
  const q = db.feed()[0].question;
  const draft = {
    action: 'save',
    id: q.id,
    revision: 1,
    question: { ...q, text: 'Updated question' },
  };
  assert.throws(
    () => db.change(author, { ...draft, question: { ...q, answer: ['Z'] } }),
    /correct answers/,
  );
  assert.throws(
    () =>
      db.change(author, {
        ...draft,
        question: { ...q, citation: { url: 'http://example.com' } },
      }),
    /HTTPS/,
  );
  db.change(author, draft);
  assert.throws(() => db.change(author, draft), /Reload/);
  const cmd = (who, action, revision, note = '') =>
    db.change(who, { id: q.id, action, revision, note });
  assert.throws(() => cmd(publisher, 'publish', 2), /Reload/);
  cmd(author, 'submit', 2);
  assert.throws(() => cmd(author, 'approve', 3), /permissions/);
  assert.throws(
    () => cmd({ ...reviewer, name: author.name }, 'approve', 3),
    /different person/,
  );
  cmd(reviewer, 'return', 3, 'Check source');
  cmd(author, 'submit', 4);
  cmd(reviewer, 'approve', 5);
  assert.deepEqual(db.detail(q.id).published, q);
  const published = cmd(publisher, 'publish', 6);
  assert.equal(published.published.text, 'Updated question');
  assert.equal(published.history.length, 6);
  cmd(publisher, 'withdraw', 7);
  assert.ok(!db.feed().some((row) => row.question.id === q.id));
  db.close();
});
test('HTTP separates the read token, hides new drafts and signs publish events', async (t) => {
  async function listen(server) {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    t.after(() => server.close());
    return 'http://127.0.0.1:' + server.address().port;
  }
  const events = [];
  const hook = await listen(
    createServer(async (req, res) => {
      let body = '';
      for await (const chunk of req) body += chunk;
      events.push({ headers: req.headers, body });
      res.writeHead(204).end();
    }),
  );
  const base = await listen(
    createCMS({ ...env, CMS_WEBHOOK_URL: hook }, ':memory:'),
  );
  const read = (url, token) =>
    fetch(base + url, { headers: { Authorization: 'Bearer ' + token } });
  assert.equal((await read('/api/items', env.CMS_READ_TOKEN)).status, 401);
  const path = '/export/CLF-C02';
  assert.equal((await read(path, author.token)).status, 404);
  const feed = async () => (await read(path, env.CMS_READ_TOKEN)).json();
  const initial = await feed();
  const { question } = initial[0];
  let item = { id: 'new', revision: 0 };
  async function act({ token }, action) {
    const res = await fetch(base + '/api/items', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token },
      body: JSON.stringify({
        id: item.id,
        revision: item.revision,
        action,
        question,
      }),
    });
    assert.equal(res.status, 200);
    item = (await res.json()).item;
  }
  await act(author, 'save');
  await act(author, 'submit');
  await act(reviewer, 'approve');
  assert.equal((await feed()).length, initial.length);
  await act(publisher, 'publish');
  const row = (await feed()).find((r) => r.question.id === item.id);
  assert.equal(row.citationUrl, question.citation.url);
  assert.equal(row.verificationStatus, 'verified');
  assert.equal(events.length, 1);
  const { headers, body } = events[0];
  assert.equal(
    headers['x-signature'],
    createHmac('sha256', env.CMS_WEBHOOK_SECRET)
      .update(headers['x-timestamp'] + '.' + body)
      .digest('hex'),
  );
});
