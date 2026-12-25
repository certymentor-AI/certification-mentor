// Only the editorial routes may change the draft, release and history together.
function collection(name, pluralName, displayName, attributes) {
  return {
    schema: {
      kind: 'collectionType',
      collectionName: 'editorial_' + pluralName,
      info: { singularName: name, pluralName, displayName },
      options: { draftAndPublish: false },
      pluginOptions: {
        'content-manager': { visible: false },
        'content-type-builder': { visible: false },
      },
      attributes,
    },
  };
}

module.exports = {
  question: collection('question', 'questions', 'Study question', {
    code: { type: 'string', unique: true, required: true },
    stage: {
      type: 'enumeration',
      enum: ['draft', 'review', 'approved', 'published'],
      required: true,
    },
    revision: { type: 'integer', required: true },
    editor: { type: 'string', required: true },
    working: { type: 'json', required: true },
    live: { type: 'json' },
  }),
  change: collection('change', 'changes', 'Question history', {
    code: { type: 'string', required: true },
    revision: { type: 'integer', required: true },
    actor: { type: 'string', required: true },
    action: { type: 'string', required: true },
    note: { type: 'text' },
    recorded: { type: 'datetime', required: true },
    snapshot: { type: 'json', required: true },
  }),
};
