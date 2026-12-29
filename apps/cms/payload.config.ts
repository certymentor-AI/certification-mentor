import { contentCollections } from './content';
import { buildConfig, type Access } from 'payload';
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
  collections: [
    {
      slug: 'users',
      auth: true,
      admin: { useAsTitle: 'email' },
      access: {
        create: admin,
        delete: admin,
        read: ({ req }) =>
          req.user?.role === 'admin' ||
          (req.user ? { id: { equals: req.user.id } } : false),
        update: admin,
      },
      hooks: {
        beforeChange: [
          ({ req, operation, data }) => {
            // Payload's first-user registration is the only anonymous create allowed.
            if (operation === 'create' && !req.user) data.role = 'admin';
            return data;
          },
        ],
      },
      fields: [
        {
          name: 'role',
          type: 'select',
          options: ['author', 'reviewer', 'publisher', 'admin'],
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
        read: ({ req }) => Boolean(req.user),
        create: ({ req }) =>
          ['admin', 'author', 'publisher'].includes(req.user?.role),
        update: admin,
        delete: () => false,
      },
      fields: [{ name: 'alt', type: 'text', required: true }],
    },
    ...contentCollections,
    Questions,
  ],
});
