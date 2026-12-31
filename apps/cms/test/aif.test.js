import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QUESTIONS } from '../../../scripts/question-data/aif-c01/aif-c01-bank.mjs';
import { aiDrafts } from '../ai-drafts.js';
import manifest from '../../frontend/src/data/aws/aif-c01/learning-manifest.json' with { type: 'json' };
import { getDomains } from '../taxonomy.js';
import { transition, validate } from '../workflow.js';

test('AIF drafts preserve all answers and explanations without publishing', () => {
  const taxonomy = getDomains(manifest.taxonomy);
  const drafts = aiDrafts();
  assert.equal(drafts.length, QUESTIONS.length);
  assert.equal(new Set(drafts.map(d => d.id)).size, drafts.length);
  for (const [index, question] of drafts.entries()) {
    const source = QUESTIONS[index];
    const { id } = question;
    validate(question, id, undefined, taxonomy);
    for (const option of source.options) {
      const target = question.options.find(o => o.text === option.text);
      assert.equal(question.answer.includes(target.id), source.answer.includes(option.id));
      assert.equal(question.explanation.whyOthersWrong[target.id], source.explanation.whyOthersWrong[option.id]);
    }
    const result = transition({id: 'aif-import', roles: ['author']},
      {id, revision: 0, stage: 'draft', published: null},
      {action: 'save', revision: 0, question}, taxonomy);
    assert.equal(result.stage, 'draft');
    assert.equal(result.live, null);
  }
});
