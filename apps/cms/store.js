import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const manifest = JSON.parse(
  readFileSync(
    new URL(
      '../frontend/src/data/aws/clf-c02/learning-manifest.json',
      import.meta.url,
    ),
  ),
);
export const domains = manifest.taxonomy.domains.map(
  ({ number, name, taskStatements, topics }) => ({
    number,
    name,
    taskStatements,
    topics: topics.map((t) => t.name),
  }),
);
export class Problem extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function requireValue(ok, message) {
  if (!ok) throw new Problem(400, message);
}
function text(s, required = true) {
  requireValue(
    typeof s === 'string' &&
      (!required || s.trim()) &&
      s.length <= 16000 &&
      !s.includes('\0'),
    'Check missing or invalid text fields.',
  );
  return s.trim();
}
function validate(q, id, previous) {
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

export const roles = {
  save: 'author',
  submit: 'author',
  approve: 'reviewer',
  return: 'reviewer',
  publish: 'publisher',
  withdraw: 'publisher',
};
const transitions = {
  save: ['draft', 'published'],
  submit: ['draft'],
  approve: ['review'],
  return: ['review', 'approved'],
  publish: ['approved'],
  withdraw: ['published', 'draft', 'review', 'approved'],
};
const stages = {
  save: 'draft',
  submit: 'review',
  approve: 'approved',
  return: 'draft',
  publish: 'published',
};
export function openStore(file) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=5000;
 PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY,revision INTEGER,stage TEXT,editor TEXT,working TEXT,live TEXT);
 CREATE TABLE IF NOT EXISTS history(seq INTEGER PRIMARY KEY,id TEXT,revision INTEGER,actor TEXT,action TEXT,note TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP, snapshot TEXT);`);
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  transaction(() => {
    if (db.prepare('SELECT 1 FROM items LIMIT 1').get()) return;
    const insert = db.prepare(
      "INSERT INTO items VALUES(?,1,'published','manifest',?,?)",
    );
    for (const q of manifest.practiceQuestions) {
      const json = JSON.stringify(q);
      insert.run(q.id, json, json);
    }
  });
  function detail(id) {
    const row = db
      .prepare('SELECT *,live IS NOT NULL AS online FROM items WHERE id=?')
      .get(id);
    if (!row) throw new Problem(404, 'Question not found.');
    const { working, live, ...info } = row;
    const history = db
      .prepare(
        'SELECT revision,actor,action,note,created FROM history WHERE id=? ORDER BY seq DESC',
      )
      .all(id);
    return {
      ...info,
      question: JSON.parse(working),
      published: JSON.parse(live),
      history,
    };
  }
  return {
    close: () => db.close(),
    list: () =>
      db
        .prepare(
          "SELECT id,stage,revision,live IS NOT NULL AS online,json_extract(working,'$.text') AS text,json_extract(working,'$.domain') AS domain FROM items ORDER BY CAST(substr(id,2) AS INTEGER)",
        )
        .all(),
    detail,
    feed: () =>
      db
        .prepare('SELECT live FROM items WHERE live IS NOT NULL')
        .all()
        .map(({ live }) => {
          const question = JSON.parse(live);
          return {
            status: 'published',
            verificationStatus: 'verified',
            citationUrl: question.citation.url,
            question,
          };
        }),
    change: (user, { action, id, revision, question, note = '' }) =>
      transaction(() => {
        if (!Object.hasOwn(roles, action) || roles[action] !== user.role)
          throw new Problem(403, 'Insufficient permissions.');
        const creating = id === 'new' && action === 'save';
        if (creating)
          id =
            'q' +
            db
              .prepare(
                'SELECT MAX(CAST(substr(id,2) AS INTEGER))+1 AS n FROM items',
              )
              .get().n;
        requireValue(
          typeof id === 'string' && /^q\d+$/.test(id),
          'Invalid question ID.',
        );
        const old = creating
          ? { stage: 'draft', revision: 0, published: null }
          : detail(id);
        if (
          old.revision !== revision ||
          !transitions[action].includes(old.stage)
        )
          throw new Problem(409, 'Question changed. Reload before continuing.');
        if (action === 'approve' && old.editor === user.name)
          throw new Problem(403, 'A different person must review.');
        note = text(note, action === 'return');
        const next =
          action === 'save'
            ? validate(question, id, old.question)
            : old.question;
        const stage =
          action === 'withdraw'
            ? old.stage === 'published'
              ? 'draft'
              : old.stage
            : stages[action];
        const editor = action === 'save' ? user.name : old.editor;
        if (action === 'withdraw' && !old.published)
          throw new Problem(409, 'Already offline.');
        const live =
          action === 'publish'
            ? next
            : action === 'withdraw'
              ? null
              : old.published;
        const json = JSON.stringify(next);
        db.prepare('INSERT OR REPLACE INTO items VALUES(?,?,?,?,?,?)').run(
          id,
          revision + 1,
          stage,
          editor,
          json,
          live ? JSON.stringify(live) : null,
        );
        db.prepare(
          'INSERT INTO history(id,revision,actor,action,note,snapshot) VALUES(?,?,?,?,?,?)',
        ).run(id, revision + 1, user.name, action, note, json);
        return detail(id);
      }),
  };
}
