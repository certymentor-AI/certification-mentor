import { factors, staff, verifyStaff } from './staff';
import { auditEvents, policies, audited } from './safeguards';
import { contentCollections } from './content';
import {
  APIError,
  buildConfig,
  type Access,
  type CollectionConfig,
} from 'payload';
import { postgresAdapter } from '@payloadcms/db-postgres';
import { Questions } from './questions';

const admin: Access = ({ req }) => req.user?.role === 'admin';
const secret = process.env.PAYLOAD_SECRET;
const connectionString = process.env.PAYLOAD_DATABASE_URL;
if (
  !secret ||
  secret.length < 32 ||
  !connectionString ||
  !process.env.CMS_READ_TOKEN ||
  process.env.CMS_READ_TOKEN.length < 32
)
  throw Error('Run CMS setup before starting Payload.');
if (process.env.CMS_WEBHOOK_URL) {
  const url = new URL(process.env.CMS_WEBHOOK_URL);
  if (
    url.protocol !== 'https:' &&
    !(
      url.protocol === 'http:' &&
      ['127.0.0.1', 'localhost'].includes(url.hostname)
    )
  )
    throw Error('Use HTTPS or localhost for the CMS webhook.');
  if (
    !process.env.CMS_WEBHOOK_SECRET ||
    process.env.CMS_WEBHOOK_SECRET.length < 32 ||
    process.env.CMS_WEBHOOK_SECRET === process.env.CMS_READ_TOKEN
  )
    throw Error('Set a distinct webhook secret.');
}
const staffCollections: CollectionConfig[] = [
  policies,
  {
    slug: 'users',
    auth: { useSessions: true },
    admin: { useAsTitle: 'email' },
    access: {
      create: admin,
      delete: () => false,
      read: ({ req }) =>
        req.user?.role === 'admin' ||
        (req.user ? { id: { equals: req.user.id } } : false),
      update: admin,
    },
    hooks: {
      beforeLogin: [
        async ({ req, user }) => {
          if (!user.active || !['admin', 'author'].includes(user.role))
            throw new APIError('Inactive account.', 403);
          await verifyStaff(
            req,
            String(user.id),
            String(req.data?.otp ?? ''),
            true,
          );
          return user;
        },
      ],
      beforeChange: [
        ({ req, operation, data, originalDoc }) => {
          if (
            operation === 'update' &&
            originalDoc.role === 'admin' &&
            (data.role !== 'admin' || data.active === false) &&
            originalDoc.id === req.user?.id
          )
            throw new APIError(
              'An administrator cannot demote their own account.',
              403,
            );
          if (
            operation === 'update' &&
            (data.role !== originalDoc.role ||
              data.active !== originalDoc.active)
          )
            data.sessions = [];
          // Payload's first-user registration is the only anonymous create allowed.
          if (operation === 'create' && !req.user) data.role = 'admin';
          return data;
        },
      ],
    },
    fields: [
      {
        name: 'active',
        type: 'checkbox',
        defaultValue: true,
        required: true,
      },
      {
        name: 'role',
        type: 'select',
        options: [
          { value: 'author', label: 'Editor' },
          { value: 'admin', label: 'Admin' },
        ],
        required: true,
        defaultValue: 'author',
      },
    ],
  },
  {
    slug: 'media',
    upload: {
      staticDir: 'data/media',
      mimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
    },
    access: {
      read: staff,
      create: ({ req }) => ['admin', 'author'].includes(req.user?.role),
      update: admin,
      delete: () => false,
    },
    fields: [{ name: 'alt', type: 'text', required: true }],
  },
  ...contentCollections,
  Questions,
];

export default buildConfig({
  secret,
  db: postgresAdapter({
    pool: { connectionString, max: 5 },
    transactionOptions: { isolationLevel: 'serializable' },
  }),
  admin: {
    user: 'users',
    components: {
      Nav: './studio/Navigation#Navigation',
      views: { dashboard: { Component: './studio/Dashboard#Dashboard' } },
    },
    importMap: {
      baseDir: process.cwd(),
      importMapFile: process.cwd() + '/app/admin/importMap.js',
    },
    meta: { titleSuffix: ' | CertyMentor' },
  },
  typescript: { autoGenerate: false },
  graphQL: { disable: true },
  collections: [factors, auditEvents, ...staffCollections.map(audited)],
});
