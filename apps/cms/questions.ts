import { staff } from './staff';
import { approvalFields, checkApproval } from './safeguards';
import { randomInt } from 'node:crypto';
import {
  APIError,
  type Access,
  type CollectionConfig,
  type Field,
} from 'payload';
import { transition, Problem, roles } from './workflow.js';
import { notify } from './delivery.js';
import { examField, loadDomain, relations } from './content';
const signedIn: Access = staff;
const text = (name: string): Field => ({
  name,
  type: 'textarea',
  required: name === 'text',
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
    components: {
      views: { edit: { default: { Component: './studio/Editor#Editor' } } },
    },
    useAsTitle: 'text',
    defaultColumns: [
      'code',
      'certification',
      'text',
      'stage',
      'needsMappingReview',
      'rewardPoints',
    ],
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
    ...approvalFields,
    {
      ...examField,
      required: false,
      admin: { description: 'Choose before submitting for review.' },
    },
    {
      name: 'rewardPoints',
      type: 'number',
      min: 0,
      defaultValue: 0,
      admin: {
        ...sidebar,
        description:
          'Points for the first correct answer. Zero disables the reward.',
      },
    },
    {
      name: 'liveRewardPoints',
      type: 'number',
      defaultValue: 0,
      admin: { hidden: true },
    },
    {
      name: 'needsMappingReview',
      type: 'checkbox',
      defaultValue: false,
      admin: status,
    },
    {
      name: 'code',
      type: 'text',
      unique: true,
      defaultValue: () => 'q' + randomInt(1000000000, 9999999999),
      required: true,
      admin: {
        description:
          'Stable exam ID, for example q491. Cannot change after creation.',
      },
    },
    text('text'),
    { name: 'domain', type: 'number', required: false },
    { name: 'topic', type: 'text', required: false },
    { name: 'taskStatement', type: 'text', required: false },
    text('concept'),
    {
      name: 'difficulty',
      type: 'select',
      options: ['easy', 'medium', 'hard'],
      required: false,
    },
    {
      name: 'options',
      type: 'json',
      required: false,
      admin: {
        description: 'List of choices, each with an id (A to H) and text.',
      },
    },
    {
      name: 'answer',
      type: 'select',
      hasMany: true,
      options: 'ABCDEFGH'.split(''),
      required: false,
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
        { name: 'url', type: 'text', required: false },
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
      async ({ req, originalDoc: old, data, operation }) => {
        const creating = operation === 'create';
        const code = creating ? data.code : old.code;
        if (
          typeof code !== 'string' ||
          !/^q[1-9]\d*$/.test(code) ||
          data.code !== code
        )
          throw new APIError('Use a unique, unchanging q-number.', 400);
        const certification = relations(data.certification);
        if (
          !creating &&
          old.live &&
          certification !== relations(old.certification)
        )
          throw new APIError(
            'Withdraw the published question before changing its certification.',
            400,
          );
        const domain =
          certification && data.domain
            ? await loadDomain(req, certification, data.domain)
            : null;
        const domains = domain ? [domain] : [];
        const needsMappingReview = Boolean(
          domain &&
          !domain.taskStatements.some(
            (task: { id: string }) => task.id === data.taskStatement,
          ),
        );
        const rewardPoints = data.rewardPoints ?? 0;
        if (!Number.isSafeInteger(rewardPoints) || rewardPoints < 0)
          throw new APIError('Use nonnegative whole points.', 400);
        // AIF seed content can only enter as an unpublished draft.
        if (req.context.importDraft === true && creating && !req.user) {
          const author = { id: 'aif-import', name: 'aif-import', roles: ['author'] };
          const next = transition(
            author,
            { id: code, stage: 'draft', revision: 0, published: null },
            { action: 'save', revision: 0, question: question(data) },
            domains,
          );
          return {
            ...data, stage: next.stage, revision: next.revision, editor: next.editor,
            changedBy: author.name, needsMappingReview, rewardPoints: 0,
            live: null, liveRewardPoints: 0, lastAction: 'save', action: 'save',
          };
        }
        if (req.context.initialImport === true && creating && !req.user) {
          if (!domain?.topics.includes(data.topic))
            throw new APIError('Unknown topic.', 400);
          const live = question(data);
          return {
            ...data,
            stage: 'published',
            needsMappingReview,
            rewardPoints,
            liveRewardPoints: rewardPoints,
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
        if (['submit', 'approve', 'publish'].includes(action) && !domain)
          throw new APIError(
            'Choose a certification and domain before review.',
            400,
          );
        if (creating && action !== 'save')
          throw new APIError('Save a draft first.', 400);
        if (
          !creating &&
          !['save', 'restore'].includes(action) &&
          (certification !== relations(old.certification) ||
            rewardPoints !== old.rewardPoints ||
            data.domain !== old.domain ||
            data.taskStatement !== old.taskStatement)
        )
          throw new APIError(
            'Save edits before changing the review stage.',
            400,
          );
        if (
          needsMappingReview &&
          ['submit', 'publish', 'approve'].includes(action)
        )
          throw new APIError('Resolve the task mapping before review.', 400);
        const controls = await checkApproval(req, old, action, data.note);
        const user = {
          id: 'user:' + req.user.id,
          name: req.user.email,
          roles:
            req.user.role === 'admin'
              ? Object.values(roles)
              : req.user.role === 'author'
                ? ['author', 'reviewer']
                : [],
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
            action === 'approve' && Boolean(controls.soloPolicyId),
          );
          const { id, ...working } = next.working;
          return {
            ...data,
            ...working,
            ...controls,
            code,
            stage: next.stage,
            certification,
            needsMappingReview,
            rewardPoints,
            liveRewardPoints:
              action === 'publish'
                ? rewardPoints
                : action === 'withdraw'
                  ? 0
                  : (old?.liveRewardPoints ?? 0),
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
