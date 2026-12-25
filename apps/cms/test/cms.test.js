const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const { domains, importRows } = require('../src/plugins/editorial/bank');
const { validate, transition } = require('../src/plugins/editorial/workflow');
const { matches, notify } = require('../src/plugins/editorial/delivery');
const plugin = require('../src/plugins/editorial/strapi-server');

const { items } = importRows('missing.sqlite');
const q = items[0].working;
const author = { id: 'admin:1', name: 'author', roles: ['author'] };
const reviewer = { id: 'admin:2', name: 'reviewer', roles: ['reviewer'] };
const publisher = { id: 'admin:3', name: 'publisher', roles: ['publisher'] };

test('all manifest questions can be edited, invalid answers and unsafe citations fail', () => {
  assert.ok(items.length);
  for (const { working } of items)
    assert.equal(
      validate(working, working.id, working, domains).id,
      working.id,
    );
  for (const patch of [
    { answer: ['Z'] },
    { citation: { url: 'http://example.org' } },
    { domain: 0 },
    { options: [] },
  ])
    assert.throws(() => validate({ ...q, ...patch }, q.id, q, domains), {
      status: 400,
    });
});

test('only independently approved revisions replace live content', () => {
  let row = {
    id: q.id,
    revision: 1,
    stage: 'published',
    question: q,
    published: q,
  };
  function act(user, action, patch = {}) {
    const next = transition(
      user,
      row,
      { action, revision: row.revision, ...patch },
      domains,
    );
    row = { ...row, ...next, question: next.working, published: next.live };
  }
  act(author, 'save', { question: { ...q, text: 'Edited question' } });
  assert.equal(row.published, q);
  assert.throws(() => act(author, 'submit', { revision: 1 }), { status: 409 });
  assert.throws(() => act(publisher, 'publish'), { status: 409 });
  act(author, 'submit');
  assert.throws(() => act({ ...author, roles: ['reviewer'] }, 'approve'), {
    status: 403,
  });
  assert.throws(() => act(reviewer, 'return'), { status: 400 });
  act(reviewer, 'return', { note: 'Check sources' });
  act(author, 'submit');
  act(reviewer, 'approve');
  assert.throws(() => act(author, 'publish'), { status: 403 });
  act(publisher, 'publish');
  assert.equal(row.published.text, 'Edited question');
  act(author, 'restore', { question: q });
  assert.equal(row.stage, 'draft');
  assert.equal(row.published.text, 'Edited question');
  act(publisher, 'withdraw');
  assert.equal(row.published, null);
  assert.throws(() => act(publisher, 'withdraw'), { status: 409 });
});

test('document service rejects direct writes to questions and revisions', async (t) => {
  const original = process.env.CMS_READ_TOKEN;
  process.env.CMS_READ_TOKEN = 'x'.repeat(40);
  t.after(() => {
    if (original === undefined) delete process.env.CMS_READ_TOKEN;
    else process.env.CMS_READ_TOKEN = original;
  });
  let guard;
  plugin.register({
    strapi: {
      documents: {
        use(fn) {
          guard = fn;
        },
      },
      server: { routes() {} },
      requestContext: { get() {} },
    },
  });
  for (const uid of [
    'plugin::editorial.question',
    'plugin::editorial.change',
  ]) {
    for (const action of ['create', 'update', 'delete', 'publish'])
      await assert.rejects(
        guard({ uid, action }, () => true),
        /disabled/,
      );
  }
  assert.equal(
    await guard({ uid: 'api::post.post', action: 'create' }, () => true),
    true,
  );
});

test('export uses a separate bearer credential and webhook signs the exact payload', async (t) => {
  assert.ok(matches('Bearer abc', 'abc'));
  assert.ok(!matches('Bearer xyz', 'abc'));
  assert.ok(!matches('', 'abc'));
  assert.equal(await notify({}, q.id, 2), 'disabled');
  let sent;
  t.mock.method(globalThis, 'fetch', async (_, opts) => {
    sent = opts;
    return { ok: true };
  });
  const env = {
    CMS_WEBHOOK_URL: 'http://localhost/publish',
    CMS_WEBHOOK_SECRET: 'secret',
  };
  assert.equal(await notify(env, q.id, 2), 'sent');
  assert.equal(
    sent.headers['X-Signature'],
    createHmac('sha256', 'secret')
      .update(sent.headers['X-Timestamp'] + '.' + sent.body)
      .digest('hex'),
  );
  assert.equal(JSON.parse(sent.body).revision, 2);
});
