import { seedContent } from './seed-content';
import { getPayload } from 'payload';
import config from './payload.config';
import manifest from '../frontend/src/data/aws/clf-c02/learning-manifest.json';
import { validate } from './workflow.js';
import { getDomains } from './taxonomy.js';

const payload = await getPayload({ config });
try {
  const certification = await seedContent(payload);
  const { docs } = await payload.find({
    collection: 'questions',
    pagination: false,
    select: { code: true },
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
  console.log('Questions imported:', count);
} finally {
  await payload.destroy();
}
