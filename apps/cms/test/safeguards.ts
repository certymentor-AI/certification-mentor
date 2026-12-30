import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { TOTP, Secret } from 'otpauth';
import { getPayload } from 'payload';
import config from '../payload.config';
const url = new URL(process.env.PAYLOAD_DATABASE_URL!);
assert.ok(
  ['localhost', '127.0.0.1'].includes(url.hostname) &&
    url.pathname.endsWith('_review') &&
    !process.env.CMS_WEBHOOK_URL,
);
const payload = await getPayload({ config });
const secret = new Secret({ size: 20 });
import { encrypt, key } from '../ops/keys.mjs';
try {
  if (!(await payload.count({ collection: 'users' })).totalDocs) {
    await payload.create({
      collection: 'users',
      data: {
        role: 'admin',
        email: randomUUID() + '@example.invalid',
        password: randomBytes(32).toString('hex'),
      },
    });
  }
  const { docs } = await payload.find({ collection: 'users', limit: 2 });
  assert.equal(docs.length, 1, 'Use a disposable copy with one admin.');
  const admin = { ...docs[0], collection: 'users' };
  assert.equal(docs[0].role, 'admin');
  await payload.create({
    collection: 'staff-factors',
    data: {
      staff: String(admin.id),
      sealed: encrypt(
        Buffer.from(secret.base32),
        key('mfa'),
        'staff:' + admin.id,
      ).toString('base64'),
      lastStep: -1,
      recovery: [],
    },
  });
  const support = { ...admin, role: 'support' };
  const args = { user: admin, overrideAccess: false, depth: 0 };
  const createPolicy = (enabled: boolean, verificationCode = '') =>
    payload.create({
      ...args,
      collection: 'approval-policies',
      data: {
        enabled,
        reason: 'Integration test',
        verificationCode,
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
      },
    });
  for (const collection of [
    'questions',
    'study-materials',
    'audit-events',
    'approval-policies',
  ]) {
    await assert.rejects(payload.find({ ...args, user: support, collection }));
  }
  await assert.rejects(
    payload.create({
      ...args,
      collection: 'audit-events',
      data: { target: 'x', actor: 'x', action: 'x' },
    }),
  );
  await assert.rejects(
    payload.update({
      ...args,
      collection: 'users',
      id: admin.id,
      data: { role: 'support' },
    }),
  );
  await assert.rejects(createPolicy(true, 'invalid'));
  const source = (
    await payload.find({
      collection: 'questions',
      where: { code: { equals: 'q1' } },
      depth: 0,
    })
  ).docs[0];
  let doc = await payload.create({
    ...args,
    collection: 'questions',
    data: {
      ...source.live,
      code: 'q' + Date.now(),
      id: undefined,
      certification: source.certification,
      action: 'save',
    },
  });
  const step = async (action: string, note = '') => {
    doc = await payload.update({
      ...args,
      collection: 'questions',
      id: doc.id,
      data: { ...doc, action, note },
    });
  };
  await step('submit');
  await assert.rejects(step('approve', 'Test reason'), /different person/);
  await assert.rejects(createPolicy(true, '12345'));
  const code = new TOTP({ secret }).generate();
  const policy = await createPolicy(true, code);
  assert.ok(!policy.verificationCode);
  await assert.rejects(createPolicy(true, code));
  await assert.rejects(step('approve'), /different person/);
  await step('approve', 'Only editor');
  assert.equal(doc.soloPolicyId, String(policy.id));
  await assert.rejects(step('publish'), /on hold/);
  await step('clearHold', 'Test clearance');
  await payload.create({
    ...args,
    collection: 'users',
    data: {
      email: randomUUID() + '@example.invalid',
      password: randomBytes(24).toString('hex'),
      role: 'author',
    },
  });
  await assert.rejects(step('publish'), /expired/);
  const events = await payload.find({
    ...args,
    collection: 'audit-events',
    where: { target: { equals: 'questions/' + doc.id } },
  });
  assert.ok(
    events.docs.some(
      (event) =>
        event.action === 'approve' && event.policyId === String(policy.id),
    ),
  );
  await assert.rejects(
    payload.delete({
      ...args,
      collection: 'audit-events',
      id: events.docs[0].id,
    }),
  );
  console.log(
    'PASS support isolation, admin protection, audit immutability, MFA, replay, holds and second staff invalidation',
  );
} finally {
  await payload.destroy();
}
