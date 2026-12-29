import assert from 'node:assert/strict';
import {
  commitTransaction,
  createLocalReq,
  getPayload,
  initTransaction,
  killTransaction,
} from 'payload';
import config from './payload.config';
import manifest from '../frontend/src/data/aws/clf-c02/learning-manifest.json';

// Reviewed against the AWS CLF-C02 exam guide. Only the first manifest
// revision is eligible. Keep every proposal behind the usual approval gate.
const proposals: [string, string, number[]][] = [
  [
    '2.2',
    'Security Services',
    [2, 41, 74, 155, 174, 218, 219, 244, 285, 328, 436, 453, 454, 467, 475],
  ],
  ['2.3', 'Identity and Access Management', [120, 481]],
  ['2.4', 'Security Services', [10, 28, 59, 278]],
  ['3.1', 'Deployment and Infrastructure as Code', [100, 341, 342]],
  ['3.2', 'AWS Networking and Global Infrastructure', [308, 459, 477]],
  ['3.3', 'AWS Compute Services', [276]],
  ['3.6', 'AWS Storage Services', [18, 322, 367, 464]],
  ['3.8', 'AWS Cloud Concepts', [396]],
  ['4.2', 'AWS Pricing and Cost Management', [44, 131, 417]],
];

const serverless = {
  answer: ['D'],
  explanation: {
    summary: 'AWS manages the underlying server infrastructure.',
    whyCorrect:
      'Developers deploy application code while AWS provisions and maintains the servers.',
    whyOthersWrong: {
      A: 'You still deploy and maintain your application.',
      B: 'You remain responsible for application security and access controls.',
      C: 'Applications still need monitoring and logging.',
    },
  },
  citation: {
    url: 'https://aws.amazon.com/what-is/serverless-computing/',
    excerpt: '',
  },
  examTip: 'Identify who manages the servers and who manages the application.',
  commonTrap:
    'Serverless applications still require deployment and monitoring.',
};

const payload = await getPayload({ config });
const req = await createLocalReq({}, payload);
try {
  if (!(await initTransaction(req))) throw Error('A transaction is required.');
  const find = async (collection: string, key: string, value: string) => {
    const result = await payload.find({
      collection,
      req,
      depth: 0,
      limit: 1,
      where: { [key]: { equals: value } },
    });
    if (!result.docs[0]) throw Error('Missing ' + collection + ' ' + value);
    return result.docs[0];
  };
  const exam = await find('certifications', 'code', 'CLF-C02');
  const domain = await find('domains', 'key', exam.id + ':2');
  const task = manifest.taxonomy.domains
    .find((d) => d.number === 2)!
    .taskStatements.find((t) => t.id === '2.2')!;
  if (!domain.tasks.some((t: { code: string }) => t.code === task.id)) {
    const tasks = [...domain.tasks];
    tasks.splice(1, 0, { code: task.id, statement: task.statement });
    await payload.update({
      collection: 'domains',
      id: domain.id,
      req,
      depth: 0,
      data: { ...domain, tasks },
    });
  }

  // Local-only author identity for version history. No login or publishing role.
  req.user = {
    id: 'clf-c02-mapping',
    collection: 'users',
    role: 'author',
    email: 'curriculum-import@example.invalid',
  };
  let submitted = 0;
  for (const [taskStatement, topic, numbers] of proposals) {
    for (const number of numbers) {
      const code = 'q' + number;
      const doc = await find('questions', 'code', code);
      if (
        doc.certification !== exam.id ||
        doc.stage !== 'published' ||
        doc.revision !== 1 ||
        doc.editor !== 'manifest' ||
        doc.domain !== 2 ||
        doc.taskStatement !== '2.2'
      )
        continue;
      const source = manifest.practiceQuestions.find((q) => q.id === code);
      assert.deepEqual(doc.live, source, 'Unexpected source for ' + code);
      const domainNumber = Number(taskStatement.split('.')[0]);
      const note = [
        'CLF-C02 curriculum review. Verify task ' +
          taskStatement +
          ' and topic ' +
          topic +
          '.',
        number === 276
          ? 'Proposed answer correction from A to D. Check the serverless reference.'
          : '',
        number === 464
          ? 'Check the answer and retrieval assumptions. Compare Glacier Instant Retrieval with Intelligent-Tiering before approval.'
          : '',
      ]
        .filter(Boolean)
        .join(' ');
      const update = (data: Record<string, unknown>) =>
        payload.update({
          collection: 'questions',
          id: doc.id,
          req,
          depth: 0,
          overrideAccess: false,
          data,
        });
      const draft = await update({
        ...doc,
        domain: domainNumber,
        topic,
        taskStatement,
        note,
        action: 'save',
        ...(number === 276 ? serverless : {}),
      });
      const review = await update({ ...draft, action: 'submit', note });
      assert.equal(review.stage, 'review');
      assert.equal(review.needsMappingReview, false);
      assert.deepEqual(review.live, doc.live);
      assert.equal(review.liveRewardPoints, doc.liveRewardPoints);
      submitted++;
    }
  }
  await commitTransaction(req);
  console.log('Submitted for review:', submitted);
} catch (error) {
  await killTransaction(req);
  throw error;
} finally {
  await payload.destroy();
}
