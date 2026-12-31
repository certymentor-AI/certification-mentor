import { writeFile } from 'node:fs/promises';
import { getPayload } from 'payload';
import config from './payload.config';
import { findExam } from './app/export/access';
import { publishedAiQuestions } from './ai-drafts.js';

const payload = await getPayload({ config });
try {
  const exam = await findExam(payload, 'AIF-C01');
  if (!exam) throw Error('AIF-C01 is not available');
  const { docs } = await payload.find({
    collection: 'questions',
    where: { certification: { equals: exam.id } },
    pagination: false,
    depth: 0,
    sort: 'id',
    select: { live: true, code: true },
  });
  // Only the immutable published snapshot is learner-facing, never the working draft.
  const questions = publishedAiQuestions(docs);
  await writeFile(new URL('../frontend/src/data/aws/aif-c01/published.json', import.meta.url),
    JSON.stringify(questions, null, 2) + '\n');
} finally {
  await payload.destroy();
}
