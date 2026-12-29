// Run only in a disposable, seeded PostgreSQL database. No real user credentials are needed.
import assert from 'node:assert/strict';
import { getPayload } from 'payload';
import config from '../payload.config';
import manifest from '../../frontend/src/data/aws/clf-c02/learning-manifest.json';
import { randomUUID } from 'node:crypto';

const url = new URL(process.env.PAYLOAD_DATABASE_URL!);
if (
  !['127.0.0.1', 'localhost'].includes(url.hostname) ||
  !url.pathname.endsWith('_review') ||
  process.env.CMS_WEBHOOK_URL
)
  throw Error(
    'Use a disposable local _review database with webhooks disabled.',
  );
const payload = await getPayload({ config });
const admin = {
  id: 500001,
  collection: 'users',
  role: 'admin',
  email: 'admin@example.invalid',
};
const reviewer = {
  ...admin,
  id: 500002,
  role: 'reviewer',
  email: 'reviewer@example.invalid',
};
const uid = randomUUID();
try {
  const create = (collection: string, data: Record<string, unknown>) =>
    payload.create({
      collection,
      data,
      user: admin,
      overrideAccess: false,
      depth: 0,
    });
  const draft = await create('questions', {
    text: 'A prompt without a domain',
    action: 'save',
  });
  assert.ok(/^q[0-9]+$/.test(draft.code));
  assert.equal(draft.stage, 'draft');
  assert.equal(draft.live, null);
  await assert.rejects(
    payload.update({
      collection: 'questions',
      id: draft.id,
      user: admin,
      overrideAccess: false,
      data: { ...draft, action: 'submit' },
    }),
    /before review/,
  );
  const { id: certification } = await create('certifications', {
    title: 'Test exam',
    provider: 'Example',
    code: 'TEST-' + uid,
    slug: 'test-' + uid,
    availability: 'available',
    path: '/example/study',
  });
  const { id: topic } = await create('topics', {
    certification,
    slug: 'example',
    name: 'Example',
  });
  const {
    docs: [aws],
  } = await payload.find({
    collection: 'certifications',
    where: { code: { equals: 'CLF-C02' } },
  });
  const domain = {
    number: 1,
    name: 'Example',
    tasks: [{ code: '1.a', statement: 'Study' }],
    weightPercent: 100,
    topics: [topic],
  };
  await assert.rejects(
    create('domains', { ...domain, certification: aws.id }),
    /same certification/,
  );
  await create('domains', { ...domain, certification });
  let article = await create('study-materials', {
    title: 'New lesson',
    certification,
    kind: 'lesson',
    topics: [topic],
    body: 'First version',
  });
  const key = article.resourceKey;
  assert.match(key, /^new-lesson-/);
  const editArticle = async (action: string, user = admin, patch = {}) => {
    article = await payload.update({
      collection: 'study-materials',
      id: article.id,
      data: { ...article, ...patch, action },
      user,
      overrideAccess: false,
      depth: 0,
    });
  };
  await editArticle('submit');
  await assert.rejects(
    editArticle('approve'),
    /appropriate role|different person/,
  );
  await editArticle('approve', reviewer);
  await assert.rejects(editArticle('publish'), /on hold/);
  await editArticle('clearHold', admin, { note: 'Test release' });
  await editArticle('publish');
  await editArticle('save', admin, { title: 'Changed', body: 'New draft' });
  assert.equal(article.release.body, 'First version');
  assert.equal(article.resourceKey, key);
  await editArticle('submit');
  await editArticle('approve', reviewer);
  await assert.rejects(editArticle('publish'), /on hold/);
  await editArticle('clearHold', admin, { note: 'Test release' });
  await editArticle('publish');
  assert.equal(article.release.body, 'New draft');
  const { id: ignored, ...source } = manifest.practiceQuestions[0];
  const question = {
    ...source,
    code: 'q' + Date.now(),
    certification,
    domain: 1,
    topic: 'Example',
    taskStatement: '1.a',
    rewardPoints: 15,
    action: 'save',
  };
  await assert.rejects(
    create('questions', { ...question, rewardPoints: 0.5 }),
    /whole points/,
  );
  await assert.rejects(
    create('questions', { ...question, topic: 'AWS CAF' }),
    /topic within/,
  );
  let doc = await create('questions', question);
  const update = async (action: string, user = admin, patch = {}) => {
    doc = await payload.update({
      collection: 'questions',
      id: doc.id,
      data: { ...doc, ...patch, action },
      user,
      overrideAccess: false,
      depth: 0,
    });
  };
  await update('submit');
  await assert.rejects(update('approve'), /different person/);
  await update('approve', reviewer);
  await assert.rejects(
    update('publish', admin, { rewardPoints: 99 }),
    /Save edits/,
  );
  await assert.rejects(
    update('publish', admin, { releaseCleared: true }),
    /on hold/,
  );
  await update('clearHold', admin, { note: 'Test release' });
  await update('publish');
  assert.equal(doc.liveRewardPoints, 15);
  await update('save', admin, { rewardPoints: 25, liveRewardPoints: 100 });
  assert.equal(doc.liveRewardPoints, 15);
  assert.equal(doc.rewardPoints, 25);
  await update('withdraw');
  assert.equal(doc.live, null);
  assert.equal(doc.liveRewardPoints, 0);
  console.log(
    'PASS cross-certification isolation, approval and published rewards',
  );
} finally {
  await payload.destroy();
}
