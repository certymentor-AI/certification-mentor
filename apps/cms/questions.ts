import {
  APIError,
  type Access,
  type CollectionConfig,
  type Field,
} from 'payload';
import { transition, Problem, roles } from './workflow.js';
import { notify } from './delivery.js';
import { getDomains } from './taxonomy.js';
import manifest from '../frontend/src/data/aws/clf-c02/learning-manifest.json';

const domains = getDomains(manifest.taxonomy);
const signedIn: Access = ({ req }) => Boolean(req.user);
const text = (name: string): Field => ({
  name,
  type: 'textarea',
  required: true,
});
const sidebar = { position: 'sidebar' as const };
const status = { ...sidebar, readOnly: true };
const keys = [
  'domain',
  'topic',
  'taskStatement',
  'concept',
  'difficulty',
  'text',
  'options',
  'answer',
  'explanation',
  'citation',
  'examTip',
  'commonTrap',
];
function question(doc: Record<string, unknown>) {
  return {
    id: doc.code,
    ...Object.fromEntries(keys.map((key) => [key, doc[key]])),
  };
}
export const Questions: CollectionConfig = {
  slug: 'questions',
  labels: { singular: 'Question', plural: 'Question Bank' },
  admin: {
    useAsTitle: 'text',
    defaultColumns: ['code', 'text', 'stage', 'revision'],
  },
  access: {
    read: signedIn,
    readVersions: signedIn,
    create: ({ req }) => ['author', 'admin'].includes(req.user?.role),
    update: signedIn,
    delete: () => false,
  },
  versions: { maxPerDoc: 100 },
  fields: [
    {
      name: 'code',
      type: 'text',
      unique: true,
      required: true,
      admin: {
        description:
          'Stable exam ID, for example q491. Cannot change after creation.',
      },
    },
    text('text'),
    { name: 'domain', type: 'number', required: true },
    { name: 'topic', type: 'text', required: true },
    { name: 'taskStatement', type: 'text', required: true },
    text('concept'),
    {
      name: 'difficulty',
      type: 'select',
      options: ['easy', 'medium', 'hard'],
      required: true,
    },
    {
      name: 'options',
      type: 'json',
      required: true,
      admin: {
        description: 'List of choices, each with an id (A to H) and text.',
      },
    },
    {
      name: 'answer',
      type: 'select',
      hasMany: true,
      options: 'ABCDEFGH'.split(''),
      required: true,
    },
    {
      name: 'explanation',
      type: 'group',
      fields: [
        text('summary'),
        text('whyCorrect'),
        { name: 'whyOthersWrong', type: 'json' },
      ],
    },
    {
      name: 'citation',
      type: 'group',
      fields: [
        { name: 'url', type: 'text', required: true },
        { name: 'excerpt', type: 'textarea' },
      ],
    },
    { name: 'examTip', type: 'textarea' },
    { name: 'commonTrap', type: 'textarea' },
    { name: 'stage', type: 'text', admin: status },
    { name: 'revision', type: 'number', admin: status },
    {
      name: 'action',
      type: 'select',
      options: Object.keys(roles).filter((k) => k !== 'restore'),
      defaultValue: 'save',
      admin: {
        ...sidebar,
        description:
          'Choose the workflow action, then click Save. Save content changes before submitting.',
      },
    },
    { name: 'note', type: 'textarea', admin: sidebar },
    { name: 'lastAction', type: 'text', admin: status },
    { name: 'changedBy', type: 'text', admin: status },
    { name: 'editor', type: 'text', admin: { hidden: true } },
    { name: 'live', type: 'json', admin: { hidden: true } },
  ],
  hooks: {
    beforeOperation: [
      ({ operation, req }) => {
        if (operation === 'restoreVersion') req.context.restoring = true;
      },
    ],
    beforeChange: [
      ({ req, originalDoc: old, data, operation }) => {
        const creating = operation === 'create';
        const code = creating ? data.code : old.code;
        if (
          typeof code !== 'string' ||
          !/^q[1-9]\d*$/.test(code) ||
          data.code !== code
        )
          throw new APIError('Use a unique, unchanging q-number.', 400);
        if (req.context.initialImport === true && creating && !req.user) {
          const live = question(data);
          return {
            ...data,
            stage: 'published',
            revision: 1,
            editor: 'manifest',
            changedBy: 'manifest',
            lastAction: 'import',
            live,
            action: 'save',
          };
        }
        if (!req.user) throw new APIError('Sign in first.', 403);
        const restoring = req.context.restoring === true;
        const action = restoring ? 'restore' : data.action;
        if (typeof action !== 'string' || (!restoring && action === 'restore'))
          throw new APIError('Invalid action.', 400);
        const user = {
          id: 'user:' + req.user.id,
          name: req.user.email,
          roles:
            req.user.role === 'admin' ? Object.values(roles) : [req.user.role],
        };
        const previous = creating
          ? { id: code, stage: 'draft', revision: 0, published: null }
          : {
              id: code,
              editor: old.editor,
              stage: old.stage,
              revision: old.revision,
              question: question(old),
              published: old.live,
            };
        try {
          const next = transition(
            user,
            previous,
            {
              action,
              revision: creating ? 0 : restoring ? old.revision : data.revision,
              question: question(data),
              note: data.note ?? '',
            },
            domains,
          );
          const { id, ...working } = next.working;
          return {
            ...data,
            ...working,
            code,
            stage: next.stage,
            editor: next.editor,
            live: next.live,
            revision: next.revision,
            changedBy: user.name,
            lastAction: action,
            action: 'save',
            note: next.note,
          };
        } catch (error) {
          if (error instanceof Problem)
            throw new APIError(error.message, error.status);
          throw error;
        }
      },
    ],
    afterChange: [
      async ({ doc, req }) => {
        if (
          ['publish', 'withdraw'].includes(doc.lastAction) &&
          (await notify(process.env, doc.code, doc.revision)) === 'failed'
        )
          req.payload.logger.warn(
            'CMS webhook failed. Backend cache will expire normally.',
          );
        return doc;
      },
    ],
  },
};
