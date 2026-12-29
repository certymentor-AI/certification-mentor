class Problem extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function requireValue(ok, message) {
  if (!ok) throw new Problem(400, message);
}
function text(s, required = true) {
  if (!required && (s === null || s === undefined)) return '';
  requireValue(
    typeof s === 'string' &&
      (!required || s.trim()) &&
      s.length <= 16000 &&
      !s.includes('\0'),
    'Check missing or invalid text fields.',
  );
  return s.trim();
}
function validate(q, id, previous, domains) {
  const domain = domains.find((d) => d.number === q?.domain);
  requireValue(
    domain?.topics.includes(q.topic),
    'Select a topic within the exam domain.',
  );
  // Preserve legacy mappings when the editor leaves them unchanged.
  requireValue(
    domain.taskStatements.some((t) => t.id === q.taskStatement) ||
      (previous?.domain === q.domain &&
        previous.taskStatement === q.taskStatement),
    'Choose a valid task statement.',
  );
  requireValue(
    ['easy', 'medium', 'hard'].includes(q.difficulty),
    'Choose a difficulty.',
  );
  requireValue(
    Array.isArray(q.options) && q.options.length >= 2 && q.options.length <= 8,
    'Provide 2 to 8 options.',
  );
  const options = q.options.map((o) => {
    requireValue(
      typeof o?.id === 'string' && /^[A-H]$/.test(o.id),
      'Invalid option ID.',
    );
    return { id: o.id, text: text(o.text) };
  });
  const ids = new Set(options.map((o) => o.id));
  requireValue(
    ids.size === options.length &&
      new Set(options.map((o) => o.text)).size === options.length,
    'Options must be distinct.',
  );
  requireValue(
    Array.isArray(q.answer) &&
      q.answer.length > 0 &&
      q.answer.length < ids.size &&
      q.answer.every((k) => ids.has(k)) &&
      new Set(q.answer).size === q.answer.length,
    'Select correct answers and leave at least one distractor.',
  );
  const url = text(q.citation?.url);
  requireValue(
    URL.canParse(url) &&
      new URL(url).protocol === 'https:' &&
      !new URL(url).username &&
      !new URL(url).password,
    'Provide an HTTPS citation.',
  );
  const whyOthersWrong = Object.fromEntries(
    options
      .filter((o) => !q.answer.includes(o.id))
      .map(({ id }) => [
        id,
        text(q.explanation?.whyOthersWrong?.[id] ?? '', false),
      ]),
  );
  return {
    id,
    domain: q.domain,
    topic: q.topic,
    taskStatement: text(q.taskStatement),
    concept: text(q.concept),
    difficulty: q.difficulty,
    text: text(q.text),
    options,
    answer: q.answer,
    explanation: {
      summary: text(q.explanation?.summary),
      whyCorrect: text(q.explanation?.whyCorrect),
      whyOthersWrong,
    },
    citation: { url, excerpt: text(q.citation.excerpt, false) },
    examTip: text(q.examTip, false),
    commonTrap: text(q.commonTrap, false),
  };
}

const roles = {
  save: 'author',
  restore: 'author',
  submit: 'author',
  approve: 'reviewer',
  return: 'reviewer',
  clearHold: 'admin',
  publish: 'publisher',
  withdraw: 'publisher',
};
const transitions = {
  save: ['draft', 'published'],
  restore: ['draft', 'published'],
  submit: ['draft'],
  approve: ['review'],
  return: ['review', 'approved'],
  clearHold: ['approved'],
  publish: ['approved'],
  withdraw: ['published', 'draft', 'review', 'approved'],
};
const stages = {
  save: 'draft',
  restore: 'draft',
  submit: 'review',
  approve: 'approved',
  return: 'draft',
  clearHold: 'approved',
  publish: 'published',
};

// A draft can start with just the prompt. If a topic is supplied it must still belong to the selected domain.
function draft(q, id, domains) {
  const prompt = text(q?.text);
  if (q.topic)
    requireValue(
      domains.find((d) => d.number === q.domain)?.topics.includes(q.topic),
      'Select a topic within the exam domain.',
    );
  if (q.options != null)
    requireValue(
      Array.isArray(q.options) &&
        q.options.length <= 8 &&
        q.options.every(
          (o) => typeof o?.text === 'string' && /^[A-H]$/.test(o.id),
        ),
      'Invalid draft options.',
    );
  return { ...q, id, text: prompt };
}

function transition(
  user,
  old,
  { action, revision, question, note = '' },
  domains,
  soloApproved = false,
) {
  const id = old.id;
  if (!Object.hasOwn(roles, action) || !user.roles.includes(roles[action]))
    throw new Problem(403, 'Insufficient permissions.');
  if (old.revision !== revision || !transitions[action].includes(old.stage))
    throw new Problem(409, 'Question changed. Reload before continuing.');
  if (
    action === 'approve' &&
    !soloApproved &&
    (old.editor === user.id || old.editor === user.name)
  )
    throw new Problem(403, 'A different person must review.');
  note = text(note, action === 'return');
  const next =
    action === 'save' || action === 'restore'
      ? draft(question, id, domains)
      : ['submit', 'approve', 'publish'].includes(action)
        ? validate(old.question, id, undefined, domains)
        : old.question;
  const stage =
    action === 'withdraw'
      ? old.stage === 'published'
        ? 'draft'
        : old.stage
      : stages[action];
  const editor = ['save', 'restore'].includes(action) ? user.id : old.editor;
  if (action === 'withdraw' && !old.published)
    throw new Problem(409, 'Already offline.');
  const live =
    action === 'publish' ? next : action === 'withdraw' ? null : old.published;
  return { stage, editor, working: next, live, note, revision: revision + 1 };
}
export { Problem, transition, roles, validate };
