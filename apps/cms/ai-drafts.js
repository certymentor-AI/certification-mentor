import { QUESTIONS } from '../../scripts/question-data/aif-c01/aif-c01-bank.mjs';
import manifest from '../frontend/src/data/aws/aif-c01/learning-manifest.json' with { type: 'json' };
import { validate } from './workflow.js';
import { getDomains } from './taxonomy.js';

export function aiDrafts() {
  const taxonomy = getDomains(manifest.taxonomy);
  const ids = new Set();
  return QUESTIONS.map(question => {
    // Question codes are globally unique across certifications in Payload.
    if (!/^q[1-9]\d{0,4}$/.test(question.id) || ids.has(question.id))
      throw Error('Invalid AIF source ID ' + question.id);
    ids.add(question.id);
    const code = 'q' + (8000000000 + Number(question.id.slice(1)));
    return validate(question, code, undefined, taxonomy);
  });
}

export function publishedAiQuestions(docs) {
  const taxonomy = getDomains(manifest.taxonomy);
  return docs.filter(doc => doc.live).map(doc =>
    validate(doc.live, doc.code, undefined, taxonomy),
  );
}
