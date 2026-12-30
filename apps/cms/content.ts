import { staff } from './staff';
import { approvalFields, checkApproval } from './safeguards';
import { randomUUID } from 'node:crypto';
import { assets, slug as makeSlug } from './studio/assets';
import {
  APIError,
  type Access,
  type CollectionConfig,
  type Field,
  type PayloadRequest,
} from 'payload';

const read: Access = staff;
const manage: Access = ({ req }) => req.user?.role === 'admin';
const relations = (value: any) =>
  typeof value === 'object' ? value?.id : value;
export const examField = {
  name: 'certification',
  type: 'relationship',
  relationTo: 'certifications',
  required: true,
  index: true,
} as const;
const field = (name: string, required = true): Field => ({
  name,
  type: 'text',
  required,
});
const slug: Field = {
  name: 'slug',
  type: 'text',
  required: true,
  validate: (v: string | null | undefined) =>
    (v && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v)) ||
    'Use lowercase letters, digits and hyphens.',
};
const key: Field = {
  name: 'key',
  type: 'text',
  unique: true,
  admin: { hidden: true },
};
function base(
  slug: string,
  title: string,
  fields: Field[],
  columns: string[],
): CollectionConfig {
  return {
    slug,
    admin: {
      group: 'Learning content',
      useAsTitle: title,
      defaultColumns: columns,
    },
    versions: { maxPerDoc: 50 },
    access: {
      read,
      readVersions: read,
      create: manage,
      update: manage,
      delete: () => false,
    },
    fields,
  };
}
export const certifications = base(
  'certifications',
  'title',
  [
    { ...slug, unique: true },
    field('provider'),
    field('title'),
    { name: 'code', type: 'text', required: true, unique: true },
    field('icon', false),
    {
      name: 'availability',
      type: 'select',
      options: ['planned', 'available', 'retired'],
      required: true,
      defaultValue: 'planned',
    },
    {
      name: 'path',
      type: 'text',
      validate: (v: string | null | undefined) =>
        !v ||
        /^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(v) ||
        'Use an internal study path.',
    },
    { name: 'description', type: 'textarea' },
  ],
  ['provider', 'title', 'code', 'availability'],
);
certifications.hooks = {
  beforeChange: [
    ({ data, originalDoc }) => {
      if (
        originalDoc?.id &&
        (data.slug !== originalDoc.slug || data.code !== originalDoc.code)
      )
        throw new APIError('Exam code and slug are permanent.', 400);
      if (data.availability === 'available' && !data.path)
        throw new APIError('Available exams require a study path.', 400);
      return data;
    },
  ],
};
const topics = base(
  'topics',
  'name',
  [examField, slug, field('name'), key, { name: 'summary', type: 'textarea' }],
  ['name', 'certification', 'slug'],
);
topics.hooks = {
  beforeChange: [
    ({ data, originalDoc }) => {
      const exam = relations(data.certification);
      if (
        originalDoc?.id &&
        (exam !== relations(originalDoc.certification) ||
          data.name !== originalDoc.name ||
          data.slug !== originalDoc.slug)
      )
        throw new APIError(
          'Topic identity is permanent. Add a new topic instead.',
          400,
        );
      return { ...data, key: exam + ':' + data.slug };
    },
  ],
};
async function checkTopics(req: PayloadRequest, data: any) {
  const ids = (data.topics ?? []).map(relations);
  if (ids.length === 0) return;
  const { docs } = await req.payload.find({
    collection: 'topics',
    req,
    depth: 0,
    pagination: false,
    where: {
      and: [
        { id: { in: ids } },
        { certification: { equals: relations(data.certification) } },
      ],
    },
  });
  if (
    docs.length !== ids.length ||
    new Set(docs.map((t) => t.name)).size !== ids.length
  )
    throw new APIError('Use distinct topics from the same certification.', 400);
}
const topicLinks: Field = {
  name: 'topics',
  type: 'relationship',
  relationTo: 'topics',
  hasMany: true,
  required: true,
  filterOptions: ({ siblingData }: any) => ({
    certification: { equals: relations(siblingData?.certification) ?? -1 },
  }),
};
const domains = base(
  'domains',
  'name',
  [
    examField,
    key,
    { name: 'number', type: 'number', min: 1, required: true },
    field('name'),
    { name: 'weightPercent', type: 'number', min: 0, max: 100, required: true },
    {
      name: 'tasks',
      type: 'array',
      required: true,
      minRows: 1,
      fields: [field('code'), field('statement')],
    },
    topicLinks,
  ],
  ['certification', 'number', 'name', 'weightPercent'],
);
domains.hooks = {
  beforeChange: [
    async ({ data, originalDoc, req }) => {
      const exam = relations(data.certification);
      if (!data.tasks?.length || !data.topics?.length)
        throw new APIError('Choose topics and tasks.', 400);
      const codes = data.tasks.map((t: { code: string }) => t.code);
      if (
        !Number.isSafeInteger(data.number) ||
        new Set(codes).size !== codes.length
      )
        throw new APIError(
          'Use an integer domain number and distinct task codes.',
          400,
        );
      if (
        originalDoc?.id &&
        (exam !== relations(originalDoc.certification) ||
          data.number !== originalDoc.number)
      )
        throw new APIError('Cannot reassign a domain.', 400);
      await checkTopics(req, data);
      if (originalDoc?.id) {
        const nextIds = data.topics.map(relations);
        if (
          originalDoc.topics.some(
            (t: unknown) => !nextIds.includes(relations(t)),
          ) ||
          originalDoc.tasks.some(
            (t: { code: string }) => !codes.includes(t.code),
          )
        )
          throw new APIError(
            'Keep existing topics and task codes to preserve question links.',
            400,
          );
      }
      return { ...data, key: exam + ':' + data.number };
    },
  ],
};
const materials = base(
  'study-materials',
  'title',
  [
    examField,
    key,
    topicLinks,
    field('title'),
    {
      name: 'kind',
      type: 'select',
      options: ['cheat-sheet', 'diagram', 'lesson'],
      required: true,
    },
    {
      name: 'resourceKey',
      type: 'text',
      required: true,
      admin: { hidden: true },
    },
    ...approvalFields,
    { name: 'lastAction', type: 'text', admin: { hidden: true } },
    { name: 'revision', type: 'number', defaultValue: 1 },
    { name: 'stage', type: 'text' },
    { name: 'action', type: 'text' },
    { name: 'note', type: 'textarea' },
    { name: 'editor', type: 'text' },
    { name: 'release', type: 'json', admin: { hidden: true } },
    { name: 'description', type: 'textarea' },
    {
      name: 'body',
      type: 'textarea',
      admin: {
        description:
          'Markdown lesson text. Existing offline assets are referenced by resource key.',
      },
    },
    {
      name: 'visibility',
      type: 'select',
      options: ['draft', 'published'],
      defaultValue: 'draft',
      required: true,
    },
  ],
  ['title', 'kind', 'certification', 'visibility'],
);
materials.admin!.components = {
  views: { edit: { default: { Component: './studio/Editor#Editor' } } },
};
materials.access!.create = ({ req }) =>
  ['admin', 'author'].includes(req.user?.role);
materials.access!.update = read;
function materialSnapshot(doc: Record<string, any>) {
  const { title, kind, body, description, resourceKey, topics } = doc;
  return {
    title,
    kind,
    body,
    description,
    resourceKey,
    topics: topics.map(relations),
  };
}
materials.hooks = {
  beforeOperation: [
    ({ operation, req }) => {
      if (operation === 'restoreVersion') req.context.restoring = true;
    },
  ],
  beforeValidate: [
    ({ operation, data, originalDoc }) => {
      if (!data) return data;
      if (operation === 'update') data.resourceKey = originalDoc?.resourceKey;
      else if (data.kind === 'lesson')
        data.resourceKey =
          makeSlug(data.title ?? '') + '-' + randomUUID().slice(0, 8);
      return data;
    },
  ],
  beforeChange: [
    async ({ data, originalDoc: old, operation, req }) => {
      const create = operation === 'create';
      const exam = relations(data.certification);
      const key = exam + ':' + data.kind + ':' + data.resourceKey;
      if (!create && key !== old.key)
        throw new APIError(
          'A material cannot change certification or resource.',
          400,
        );
      await checkTopics(req, data);
      if (
        data.kind !== 'lesson' &&
        !assets[data.kind as keyof typeof assets]?.some(
          (a) => a.value === data.resourceKey,
        )
      )
        throw new APIError('Choose an existing resource.', 400);
      if (create && !req.user && req.context.initialImport)
        return {
          ...data,
          key,
          stage: 'published',
          revision: 1,
          release: materialSnapshot(data),
        };
      const role = req.user?.role;
      const author = ['admin', 'author'].includes(role);
      const reviewer = ['admin', 'author'].includes(role);
      const publisher = ['admin'].includes(role);
      const action = req.context.restoring ? 'save' : data.action || 'save';
      const stage = create ? 'draft' : old.stage || old.visibility;
      if (!create && !req.context.restoring && data.revision !== old.revision)
        throw new APIError('Refresh to load the latest revision.', 409);
      const controls = await checkApproval(req, old, action, data.note);
      const allowed =
        (action === 'save' &&
          author &&
          ['draft', 'published'].includes(stage)) ||
        (!create &&
          ((action === 'submit' && author && stage === 'draft') ||
            (action === 'approve' &&
              reviewer &&
              stage === 'review' &&
              (old.editor !== String(req.user?.id) || controls.soloPolicyId)) ||
            (action === 'return' &&
              reviewer &&
              ['approved', 'review'].includes(stage) &&
              data.note?.trim()) ||
            (action === 'clearHold' &&
              role === 'admin' &&
              stage === 'approved') ||
            (action === 'publish' && publisher && stage === 'approved') ||
            (action === 'withdraw' && publisher && stage === 'published')));
      if (!allowed)
        throw new APIError(
          'This action requires the appropriate role and review stage.',
          403,
        );
      const working =
        action === 'save' ? materialSnapshot(data) : materialSnapshot(old);
      if (
        action === 'submit' &&
        working.kind === 'lesson' &&
        !working.body?.trim()
      )
        throw new APIError('Write the lesson before submitting.', 400);
      const next: Record<string, string> = {
        save: 'draft',
        submit: 'review',
        approve: 'approved',
        return: 'draft',
        clearHold: 'approved',
        publish: 'published',
        withdraw: 'draft',
      };
      const prior = create
        ? null
        : (old.release ??
          (old.visibility === 'published' ? materialSnapshot(old) : null));
      const release =
        action === 'publish' ? working : action === 'withdraw' ? null : prior;
      return {
        ...data,
        ...working,
        key,
        ...controls,
        lastAction: action,
        stage: next[action],
        revision: create ? 1 : old.revision + 1,
        editor: action === 'save' ? String(req.user?.id) : old.editor,
        action: 'save',
        visibility: release ? 'published' : 'draft',
        release,
      };
    },
  ],
};
const pages = base(
  'landing-pages',
  'title',
  [
    { ...slug, unique: true },
    field('title'),
    {
      name: 'layout',
      type: 'select',
      options: ['standard', 'search-first'],
      defaultValue: 'standard',
      required: true,
    },
    { name: 'intro', type: 'textarea', required: true },
    {
      name: 'catalog',
      type: 'relationship',
      relationTo: 'certifications',
      hasMany: true,
      required: true,
    },
    field('catalogHeading'),
    field('methodHeading'),
    {
      name: 'steps',
      type: 'array',
      fields: [
        field('icon'),
        field('title'),
        { name: 'text', type: 'textarea', required: true },
      ],
    },
    {
      name: 'sample',
      type: 'group',
      fields: [
        field('label', false),
        { name: 'prompt', type: 'textarea' },
        {
          name: 'choices',
          type: 'array',
          fields: [
            field('answer'),
            field('feedback'),
            { name: 'correct', type: 'checkbox' },
          ],
        },
      ],
    },
  ],
  ['title', 'slug', 'layout', '_status'],
);
pages.access!.update = pages.access!.create = ({ req, data }) =>
  req.user?.role === 'admin' ||
  (staff({ req }) &&
    (!data ||
      (data._status === 'draft' && String(req.query.draft) === 'true')));
pages.versions = { maxPerDoc: 50, drafts: true };
pages.hooks = {
  beforeChange: [
    ({ req, data }) => {
      if (
        !(
          req.payloadAPI === 'local' &&
          !req.user &&
          req.context.initialImport
        ) &&
        req.user?.role !== 'admin' &&
        (data._status !== 'draft' || String(req.query.draft) !== 'true')
      )
        throw new APIError('Only administrators can publish pages.', 403);
      const choices = data.sample?.choices ?? [];
      if (
        data._status === 'published' &&
        (choices.length || data.sample?.prompt) &&
        (!data.sample?.prompt ||
          choices.length < 2 ||
          choices.filter((c: { correct: boolean }) => c.correct).length !== 1)
      )
        throw new APIError(
          'Provide a prompt and at least two choices with one correct answer.',
          400,
        );
      return data;
    },
  ],
};
export const contentCollections = [
  certifications,
  topics,
  domains,
  materials,
  pages,
];

export async function loadDomain(
  req: PayloadRequest,
  certification: number,
  number: number,
) {
  const { docs } = await req.payload.find({
    req,
    collection: 'domains',
    where: { key: { equals: certification + ':' + number } },
    depth: 1,
    limit: 1,
  });
  const row = docs[0];
  if (!row) throw new APIError('Select a domain from this certification.', 400);
  return {
    number: row.number,
    topics: row.topics.map((t: { name: string }) => t.name),
    taskStatements: row.tasks.map((t: { code: string }) => ({ id: t.code })),
  };
}
export { relations };
