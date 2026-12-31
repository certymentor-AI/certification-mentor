import { seedContent } from './seed-content';
import { getPayload } from 'payload';
import config from './payload.config';
import { aiDrafts } from './ai-drafts.js';
import manifest from '../frontend/src/data/aws/clf-c02/learning-manifest.json';
import { validate } from './workflow.js';
import { getDomains } from './taxonomy.js';

const payload = await getPayload({ config });
try {
  const { certification, ai } = await seedContent(payload);
  const { docs } = await payload.find({
    collection: 'questions',
    pagination: false,
    depth: 0,
    select: { code: true, certification: true },
  });
  const existing = new Set(docs.map((d) => d.code));
  let count = 0;
  for (const { id, ...data } of manifest.practiceQuestions) {
    if (existing.has(id)) continue;
    validate(data, id, undefined, getDomains(manifest.taxonomy));
    await payload.create({
      collection: 'questions',
      context: { initialImport: true },
      data: { certification, code: id, ...data },
    });
    count++;
  }
  const byCode = new Map(docs.map(d => [d.code, d.certification]));
  for (const { id, ...data } of aiDrafts()) {
    if (byCode.has(id)) {
      if (byCode.get(id) !== ai) throw Error('Question code collision: ' + id);
      continue;
    }
    await payload.create({
      collection: 'questions',
      context: { importDraft: true },
      data: { certification: ai, code: id, ...data },
    });
    count++;
  }
  console.log('Questions imported:', count);
} finally {
  await payload.destroy();
}
