import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aiDrafts, publishedAiQuestions } from '../ai-drafts.js';
import { getDomains } from '../taxonomy.js';
import { transition } from '../workflow.js';
import manifest from '../../frontend/src/data/aws/aif-c01/learning-manifest.json' with { type: 'json' };

test('AI publication smoke test covers review, live edits and withdrawal', () => {
  const taxonomy = getDomains(manifest.taxonomy);
  const [question, other] = aiDrafts();
  const author = { id: 'author', roles: ['author', 'reviewer'] };
  const reviewer = { id: 'reviewer', roles: ['reviewer'] };
  const publisher = { id: 'publisher', roles: ['publisher'] };
  let row = { id: question.id, stage: 'draft', revision: 0, published: null };
  function act(user, action, input = question) {
    const result = transition(user, row, { action, revision: row.revision, question: input }, taxonomy);
    row = { ...row, ...result, question: result.working, published: result.live };
  }
  const exported = () => publishedAiQuestions([
    { code: row.id, live: row.published, ...row.question },
    { code: other.id, live: null, ...other },
  ]);
  act(author, 'save');
  assert.deepEqual(exported(), []);
  assert.throws(() => act(publisher, 'publish'), /Question changed/);
  act(author, 'submit');
  assert.throws(() => act(author, 'approve'), /different person/);
  act(reviewer, 'approve');
  assert.deepEqual(exported(), []);
  act(publisher, 'publish');
  assert.deepEqual(exported(), [question]);
  act(author, 'save', { ...question, text: 'Unreviewed replacement' });
  assert.deepEqual(exported(), [question]);
  act(publisher, 'withdraw');
  assert.deepEqual(exported(), []);
});
