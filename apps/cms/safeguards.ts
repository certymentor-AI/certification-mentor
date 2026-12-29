import {
  APIError,
  type CollectionConfig,
  type PayloadRequest,
  type Field,
} from 'payload';
import { TOTP } from 'otpauth';

const admin = ({ req }: { req: PayloadRequest }) => req.user?.role === 'admin';
const deny = () => false;
const immutable = { read: admin, create: deny, update: deny, delete: deny };
const label = (name: string): Field => ({ name, type: 'text', required: true });

export const auditEvents: CollectionConfig = {
  slug: 'audit-events',
  admin: {
    useAsTitle: 'action',
    defaultColumns: [
      'createdAt',
      'actor',
      'action',
      'target',
      'revision',
      'stage',
    ],
  },
  access: immutable,
  fields: [
    label('actor'),
    label('action'),
    label('target'),
    { name: 'revision', type: 'number' },
    { name: 'stage', type: 'text' },
    { name: 'previousStage', type: 'text' },
    { name: 'policyId', type: 'text' },
    { name: 'reason', type: 'text' },
  ],
};

async function staffCount(req: PayloadRequest) {
  return (await req.payload.count({ collection: 'users', req })).totalDocs;
}

export async function soloPolicy(req: PayloadRequest) {
  if (!admin({ req }) || (process.env.CMS_SOLO_TOTP_SECRET?.length ?? 0) < 32)
    return null;
  const {
    docs: [latest],
  } = await req.payload.find({
    collection: 'approval-policies',
    req,
    depth: 0,
    sort: '-id',
    limit: 1,
  });
  if (
    !latest?.enabled ||
    latest.actor !== String(req.user!.id) ||
    !(Date.parse(latest.expiresAt) > Date.now()) ||
    (await staffCount(req)) !== 1
  )
    return null;
  return latest;
}

export const policies: CollectionConfig = {
  slug: 'approval-policies',
  endpoints: [
    {
      path: '/status',
      method: 'get',
      handler: async (req) => {
        if (!admin({ req }))
          return Response.json({ error: 'Forbidden' }, { status: 403 });
        const active = await soloPolicy(req);
        return Response.json(
          { expiresAt: active?.expiresAt ?? null },
          { headers: { 'Cache-Control': 'private, no-store' } },
        );
      },
    },
  ],
  admin: {
    useAsTitle: 'reason',
    defaultColumns: ['createdAt', 'enabled', 'expiresAt', 'reason'],
    description:
      'Create a decision to enable solo approval for up to 30 days or disable it immediately. A second staff account disables it.',
  },
  access: { ...immutable, create: admin },
  fields: [
    {
      name: 'enabled',
      type: 'checkbox',
      label: 'Enable solo editorial approval',
      defaultValue: false,
    },
    label('reason'),
    {
      name: 'expiresAt',
      type: 'date',
      admin: { date: { pickerAppearance: 'dayAndTime' } },
    },
    {
      name: 'verificationCode',
      type: 'text',
      virtual: true,
      admin: {
        condition: (_, data) => Boolean(data?.enabled),
        description: 'Enter a fresh six-digit authenticator code.',
      },
    },
    { name: 'actor', type: 'text', admin: { readOnly: true } },
    { name: 'usedStep', type: 'text', unique: true, admin: { hidden: true } },
  ],
  hooks: {
    beforeChange: [
      async ({ req, data }) => {
        if (!admin({ req }) || !data.reason?.trim())
          throw new APIError('Administrator and reason required.', 403);
        const actor = String(req.user!.id);
        if (!data.enabled)
          return {
            enabled: false,
            actor,
            reason: data.reason,
            expiresAt: null,
            usedStep: null,
          };
        const now = Date.now();
        const expiry = Date.parse(data.expiresAt);
        if (
          !Number.isFinite(expiry) ||
          expiry <= now ||
          expiry > now + 30 * 86400000
        )
          throw new APIError('Choose an expiry within the next 30 days.', 400);
        const secret = process.env.CMS_SOLO_TOTP_SECRET;
        if (!secret || secret.length < 32 || (await staffCount(req)) !== 1)
          throw new APIError(
            'Requires one staff account and an enrolled authenticator.',
            403,
          );
        const token = data.verificationCode;
        if (
          typeof token !== 'string' ||
          !/^\d{6}$/.test(token) ||
          new TOTP({ secret }).validate({
            token,
            timestamp: now,
            window: 0,
          }) !== 0
        )
          throw new APIError('Fresh authenticator code required.', 403);
        return {
          enabled: true,
          actor,
          reason: data.reason,
          expiresAt: new Date(expiry).toISOString(),
          usedStep: String(Math.floor(now / 30000)),
        };
      },
    ],
  },
};

export const approvalFields: Field[] = [
  {
    name: 'releaseCleared',
    type: 'checkbox',
    defaultValue: false,
    admin: { readOnly: true },
  },
  { name: 'soloPolicyId', type: 'text', admin: { hidden: true } },
];

export async function checkApproval(
  req: PayloadRequest,
  old: Record<string, any> | undefined,
  action: string,
  note: unknown,
) {
  const own =
    old?.editor === String(req.user?.id) ||
    old?.editor === 'user:' + req.user?.id ||
    (req.user?.email && old?.editor === req.user.email);
  const reason = typeof note === 'string' && note.trim();
  let soloPolicyId = null;
  if (action === 'approve' && own) {
    const policy = await soloPolicy(req);
    if (!policy || !reason)
      throw new APIError(
        'A different person must review. Solo approval requires an active policy and a reason.',
        403,
      );
    soloPolicyId = String(policy.id);
  }
  if (action === 'clearHold' || action === 'publish') {
    if (
      action === 'clearHold' &&
      (!admin({ req }) ||
        !reason ||
        old?.stage !== 'approved' ||
        old.releaseCleared)
    )
      throw new APIError(
        'Clearing a hold requires an administrator, an approved revision and a reason.',
        403,
      );
    if (action === 'publish' && old?.releaseCleared !== true)
      throw new APIError('Publication is on hold.', 409);
    soloPolicyId = old?.soloPolicyId ?? null;
    if (soloPolicyId && String((await soloPolicy(req))?.id) !== soloPolicyId)
      throw new APIError(
        'Solo approval expired. Return for independent review.',
        403,
      );
  }
  return { releaseCleared: action === 'clearHold', soloPolicyId };
}

export function audited(collection: CollectionConfig): CollectionConfig {
  const hooks = collection.hooks ?? {};
  return {
    ...collection,
    hooks: {
      ...hooks,
      afterChange: [
        ...(hooks.afterChange ?? []),
        async ({ req, doc, previousDoc, operation, data }) => {
          const slug = collection.slug;
          const policy = slug === 'approval-policies';
          const workflow = slug === 'questions' || slug === 'study-materials';
          const action = policy
            ? doc.enabled
              ? 'enable solo approval'
              : 'disable solo approval'
            : workflow
              ? doc.lastAction || data.action || operation
              : operation;
          await req.payload.create({
            collection: 'audit-events',
            req,
            data: {
              actor: req.user ? 'user:' + req.user.id : 'initialization',
              action,
              target: slug + '/' + doc.id,
              revision: doc.revision,
              stage: doc.stage ?? doc.role ?? doc._status,
              previousStage:
                previousDoc?.stage ?? previousDoc?.role ?? previousDoc?._status,
              reason: policy ? doc.reason : workflow ? doc.note : undefined,
              policyId: doc.soloPolicyId,
            },
          });
          if (
            slug === 'users' &&
            operation === 'create' &&
            req.user &&
            (await staffCount(req)) > 1
          ) {
            await req.payload.create({
              collection: 'approval-policies',
              req,
              data: {
                enabled: false,
                reason: 'Additional staff account created',
              },
            });
          }
          return doc;
        },
      ],
    },
  };
}
