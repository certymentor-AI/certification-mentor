import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { Secret, TOTP } from 'otpauth';
import {
  getPayload,
  createLocalReq,
  initTransaction,
  commitTransaction,
  killTransaction,
} from 'payload';
import config from '../payload.config';
import { resetStaff } from '../staff';
const url = new URL(process.env.PAYLOAD_DATABASE_URL!);
assert.ok(
  ['localhost', '127.0.0.1'].includes(url.hostname) &&
    url.pathname.endsWith('_review') &&
    !process.env.CMS_WEBHOOK_URL,
);
const payload = await getPayload({ config });
const rand = () => randomBytes(16).toString('hex');
const account = () => ({
  email: randomUUID() + '@example.invalid',
  password: rand(),
});
const enroll = () => {
  const secret = new Secret({ size: 20 });
  return {
    enrollSecret: secret.base32,
    otp: new TOTP({ secret }).generate(),
    recoveryCodes: Array.from({ length: 10 }, rand),
  };
};
async function api(
  path: string,
  token = '',
  body?: object,
  method = body ? 'POST' : 'GET',
  deny = false,
) {
  const res = await fetch('http://127.0.0.1:43017/api/' + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'JWT ' + token } : {}),
    },
    body: JSON.stringify(body),
  });
  if (path === 'users/login' && deny) assert.ok(!res.headers.has('set-cookie'));
  const json = await res.json();
  assert.ok(
    deny ? [401, 403, 409].includes(res.status) : res.ok,
    method +
      ' ' +
      path +
      ' ' +
      res.status +
      ' ' +
      String(json.errors?.[0]?.message ?? ''),
  );
  return json;
}
try {
  const a = account(),
    e = account();
  const admin = await payload.create({
    collection: 'users',
    data: { ...a, role: 'admin' },
  });
  const login = (body: object, deny = false) =>
    api('users/login', '', body, 'POST', deny);
  async function challenge(next: string) {
    const reply = await login({ ...a, checkFactor: true }, true);
    assert.equal(reply.errors[0].data.next, next);
    assert.ok(!reply.token);
  }
  const denied = await login(
    { ...a, password: rand(), checkFactor: true },
    true,
  );
  assert.ok(!denied.errors[0].data?.next && !denied.token);
  await challenge('setup');
  await login(a, true);
  const setup = enroll();
  const A = (await login({ ...a, ...setup })).token;
  assert.ok(A);
  await challenge('verify');
  await login({ ...a, otp: setup.otp }, true);
  await login({ ...a, otp: setup.recoveryCodes[0] });
  await login({ ...a, otp: setup.recoveryCodes[0] }, true);
  const editor = (await api('users', A, { ...e, role: 'author' })).doc;
  const E = (await login({ ...e, ...enroll() })).token;
  assert.ok(E);
  await api('users/' + editor.id, E, { role: 'admin' }, 'PATCH', true);
  await api('audit-events', E, undefined, 'GET', true);
  await api('staff-factors', A, undefined, 'GET', true);
  await api(
    'approval-policies',
    E,
    { enabled: false, reason: 'test' },
    'POST',
    true,
  );
  await api('landing-pages', E, { _status: 'published' }, 'POST', true);
  await api('questions', '', undefined, 'GET', true);
  const draft = await api('landing-pages?draft=true', E, {
    _status: 'draft',
    title: 'Disposable page',
    slug: 'test-' + Date.now(),
  });
  assert.equal(draft.doc._status, 'draft');
  await api(
    'landing-pages/' + draft.doc.id,
    E,
    { _status: 'published' },
    'PATCH',
    true,
  );
  const source = (await api('questions?where[code][equals]=q1&depth=0', E))
    .docs[0];
  for (const [writer, other] of [
    [E, A],
    [A, E],
  ]) {
    let q = (
      await api('questions?depth=0', writer, {
        ...source.live,
        code: 'q' + Date.now(),
        certification: source.certification,
        action: 'save',
      })
    ).doc;
    const step = async (actor: string, action: string, deny = false) => {
      const res = await api(
        'questions/' + q.id + '?depth=0',
        actor,
        { ...q, action, note: 'Disposable check' },
        'PATCH',
        deny,
      );
      if (!deny) q = res.doc;
    };
    await step(writer, 'submit');
    await step(writer, 'approve', true);
    await step(other, 'approve');
    assert.equal(q.stage, 'approved');
    await step(E, 'clearHold', true);
    await step(A, 'publish', true);
    await step(A, 'clearHold');
    await step(E, 'publish', true);
  }
  console.log('PASS direct Admin and Editor REST, approvals and holds');
  const req = await createLocalReq({}, payload);
  assert.ok(await initTransaction(req));
  let resetTicket;
  try {
    resetTicket = await resetStaff(
      req,
      String(admin.id),
      'Disposable recovery drill',
      'test',
    );
    await commitTransaction(req);
  } catch (err) {
    await killTransaction(req);
    throw err;
  }
  await api('audit-events', A, undefined, 'GET', true);
  await login({ ...a, ...enroll() }, true);
  await challenge('reset');
  const B = (await login({ ...a, ...enroll(), resetTicket })).token;
  await login({ ...a, ...enroll(), resetTicket }, true);
  const logs = await api(
    'audit-events?where[action][equals]=Server%20MFA%20reset',
    B,
  );
  assert.ok(
    logs.docs.some(
      (d: any) => d.target === 'users/' + admin.id && d.actor === 'server:test',
    ),
  );
  await api('users/' + editor.id, B, { active: false }, 'PATCH');
  await api('questions', E, undefined, 'GET', true);
  console.log(
    'PASS MFA enrollment, recovery replay rejection, audited reset, session invalidation and deactivation',
  );
} finally {
  await payload.destroy();
}
