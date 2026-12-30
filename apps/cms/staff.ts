import { APIError, type CollectionConfig, type PayloadRequest } from 'payload';
import { createHash, randomBytes } from 'node:crypto';
import { TOTP } from 'otpauth';
import { decrypt, encrypt, key } from './ops/keys.mjs';

const deny = () => false;
export const factors: CollectionConfig = {
  slug: 'staff-factors',
  admin: { hidden: true },
  access: { read: deny, create: deny, update: deny, delete: deny },
  fields: [
    { name: 'staff', type: 'text', unique: true, required: true },
    { name: 'sealed', type: 'text' },
    { name: 'recovery', type: 'json' },
    { name: 'lastStep', type: 'number' },
    { name: 'resetHash', type: 'text' },
    { name: 'resetUntil', type: 'date' },
  ],
};
export const staff = ({ req }: { req: PayloadRequest }) =>
  Boolean(
    req.user &&
    req.user.active !== false &&
    ['admin', 'author'].includes(req.user.role),
  );
const digest = (value: string) =>
  createHash('sha256').update(value).digest('hex');
const invalid = () =>
  new APIError('Check your authenticator or recovery code.', 401);
const attempts = new Map<string, { until: number; count: number }>();
function limit(id: string) {
  const now = Date.now();
  const entry = attempts.get(id);
  if (!entry || now >= entry.until)
    attempts.set(id, { count: 1, until: now + 300000 });
  else if (++entry.count > 8)
    throw new APIError('Try again in five minutes.', 429);
}
export async function factor(req: PayloadRequest, id: string) {
  const result = await req.payload.find({
    collection: 'staff-factors',
    req,
    where: { staff: { equals: id } },
    limit: 1,
    depth: 0,
  });
  return result.docs[0];
}
async function log(
  req: PayloadRequest,
  id: string,
  action: string,
  actor = 'user:' + id,
  reason?: string,
) {
  await req.payload.create({
    collection: 'audit-events',
    req,
    data: { actor, action, target: 'users/' + id, reason },
  });
}
function verify(secret: string, token: string, previous: number) {
  const timestamp = Date.now();
  const step = Math.floor(timestamp / 30000);
  if (
    !/^\d{6}$/.test(token) ||
    step <= previous ||
    new TOTP({ secret }).validate({ token, timestamp, window: 0 }) !== 0
  )
    throw invalid();
  return step;
}
export async function verifyStaff(
  req: PayloadRequest,
  id: string,
  token: string,
  login = false,
) {
  const row = await factor(req, id);
  const input = req.data ?? {};
  // Payload checks the password before this hook. Reject the preliminary
  // login so no session is issued until the second factor succeeds.
  if (login && input.checkFactor === true) {
    throw new APIError(
      'Staff verification required.',
      401,
      { next: row?.sealed ? 'verify' : row?.resetHash ? 'reset' : 'setup' },
      true,
    );
  }
  limit(id);
  let action = 'MFA verified';
  const values: Record<string, unknown> = { staff: id };
  if (row?.sealed && input.enrollSecret) throw invalid();
  if (!row?.sealed) {
    if (!login) throw invalid();
    if (
      row?.resetHash &&
      (Date.parse(row.resetUntil) <= Date.now() ||
        digest(String(input.resetTicket)) !== row.resetHash)
    )
      throw new APIError('A valid server reset ticket is required.', 403);
    const secret = input.enrollSecret;
    const codes = input.recoveryCodes;
    if (
      typeof secret !== 'string' ||
      !/^[A-Z2-7]{32}$/.test(secret) ||
      !Array.isArray(codes) ||
      codes.length !== 10 ||
      new Set(codes).size !== 10 ||
      !codes.every((c) => typeof c === 'string' && /^[a-f0-9]{32}$/.test(c))
    )
      throw new APIError(
        'Set up your authenticator to finish signing in.',
        401,
      );
    values.lastStep = verify(secret, token, -1);
    values.sealed = encrypt(
      Buffer.from(secret),
      key('mfa'),
      'staff:' + id,
    ).toString('base64');
    values.recovery = codes.map(digest);
    values.resetHash = null;
    values.resetUntil = null;
    action = 'Authenticator enrolled';
  } else if (login && /^[a-f0-9]{32}$/.test(token)) {
    const hashes = row.recovery as string[];
    if (!hashes.includes(digest(token))) throw invalid();
    values.recovery = hashes.filter((hash) => hash !== digest(token));
    action = 'Recovery code consumed';
  } else {
    const secret = decrypt(
      Buffer.from(row.sealed, 'base64'),
      key('mfa'),
      'staff:' + id,
    ).toString();
    values.lastStep = verify(secret, token, row.lastStep);
  }
  const args = { collection: 'staff-factors', req, data: values };
  if (row) await req.payload.update({ ...args, id: row.id });
  else await req.payload.create(args);
  await log(req, id, action);
  attempts.delete(id);
}
export async function resetStaff(
  req: PayloadRequest,
  id: string,
  reason: string,
  operator: string,
) {
  if (!reason.trim() || !operator.trim())
    throw Error('Supply the operator and incident reason.');
  const account = await req.payload.db.findOne<{
    id: number;
    active: boolean;
    role: string;
  }>({
    collection: 'users',
    where: { id: { equals: id } },
    req,
  });
  if (!account?.active) throw Error('Staff member is inactive.');
  const ticket = randomBytes(24).toString('hex');
  const row = await factor(req, id);
  const args = {
    collection: 'staff-factors',
    req,
    data: {
      staff: id,
      resetHash: digest(ticket),
      resetUntil: new Date(Date.now() + 900000).toISOString(),
      sealed: null,
      lastStep: null,
      recovery: [],
    },
  };
  if (row) await req.payload.update({ ...args, id: row.id });
  else await req.payload.create(args);
  await req.payload.db.updateOne({
    collection: 'users',
    id: account.id,
    req,
    returning: false,
    data: {
      ...account,
      sessions: [],
      resetPasswordToken: null,
      resetPasswordExpiration: null,
    },
  });
  if (account.role === 'admin') {
    req.user = { ...account, collection: 'users' };
    await req.payload.create({
      collection: 'approval-policies',
      req,
      data: { enabled: false, reason: 'Server MFA reset' },
    });
  }
  await log(req, id, 'Server MFA reset', 'server:' + operator, reason);
  return ticket;
}
