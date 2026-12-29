import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import manifest from '../../frontend/src/data/aws/clf-c02/learning-manifest.json' with { type: 'json' };
import { getDomains } from '../taxonomy.js';
import { validate, transition } from '../workflow.js';
import { matches, notify } from '../delivery.js';
const domains = getDomains(manifest.taxonomy);
const items = manifest.practiceQuestions.map((working) => ({ working }));
const q = items[0].working;
const author = { id: 'user:1', name: 'author', roles: ['author'] };
const reviewer = { id: 'user:2', name: 'reviewer', roles: ['reviewer'] };
const publisher = { id: 'user:3', name: 'publisher', roles: ['publisher'] };
test('all manifest questions can be edited, invalid answers and unsafe citations fail', () => {
  assert.ok(items.length);
  for (const { working } of items)
    assert.equal(
      validate(working, working.id, undefined, domains).id,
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

test('new questions normalize empty optional fields for the backend', () => {
  const input = {
    ...q,
    taskStatement: domains.find((d) => d.number === q.domain).taskStatements[0]
      .id,
    examTip: null,
    commonTrap: undefined,
    citation: { url: q.citation.url },
  };
  const saved = validate(input, 'q491', undefined, domains);
  assert.equal(saved.examTip, '');
  assert.equal(saved.commonTrap, '');
  assert.equal(saved.citation.excerpt, '');
  assert.throws(
    () => validate({ ...input, text: null }, 'q491', undefined, domains),
    { status: 400 },
  );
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

test('a prompt alone saves as a draft but cannot enter review', () => {
  const old = { id: 'q999', revision: 0, stage: 'draft', published: null };
  const next = transition(
    author,
    old,
    { action: 'save', revision: 0, question: { text: 'New prompt' } },
    [],
  );
  assert.equal(next.working.text, 'New prompt');
  assert.equal(next.live, null);
  assert.throws(
    () =>
      transition(
        author,
        { ...old, ...next, question: next.working },
        { action: 'submit', revision: 1 },
        [],
      ),
    { status: 400 },
  );
  assert.throws(
    () =>
      transition(
        author,
        old,
        { action: 'save', revision: 0, question: { text: '  ' } },
        [],
      ),
    { status: 400 },
  );
});
