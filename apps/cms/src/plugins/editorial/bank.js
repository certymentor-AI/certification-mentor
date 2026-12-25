const { readFileSync, existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { Problem, transition } = require('./workflow');

const manifest = JSON.parse(
  readFileSync(
    resolve(
      __dirname,
      '../../../../frontend/src/data/aws/clf-c02/learning-manifest.json',
    ),
    'utf8',
  ),
);
const domains = manifest.taxonomy.domains.map(
  ({ number, name, taskStatements, topics }) => ({
    number,
    name,
    taskStatements,
    topics: topics.map((t) => t.name),
  }),
);

// Read one consistent legacy snapshot. Never write to the previous CMS database.
function importRows(file) {
  if (!existsSync(file)) {
    return {
      items: manifest.practiceQuestions.map((q) => ({
        code: q.id,
        revision: 1,
        stage: 'published',
        editor: 'manifest',
        working: q,
        live: q,
      })),
      history: [],
    };
  }
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    db.exec('BEGIN');
    const items = db
      .prepare('SELECT * FROM items')
      .all()
      .map(({ id, working, live, ...row }) => ({
        code: id,
        ...row,
        working: JSON.parse(working),
        live: JSON.parse(live),
      }));
    const history = db
      .prepare('SELECT * FROM history ORDER BY seq')
      .all()
      .map((row) => ({
        code: row.id,
        actor: row.actor,
        revision: row.revision,
        action: row.action,
        recorded: row.created.replace(' ', 'T') + 'Z',
        note: row.note,
        snapshot: JSON.parse(row.snapshot),
      }));
    if (!items.length)
      throw Error('The legacy question bank is empty. Check the import file.');
    return { items, history };
  } finally {
    db.close();
  }
}

function bank(strapi) {
  const questions = strapi.db.query('plugin::editorial.question');
  const changes = strapi.db.query('plugin::editorial.change');

  // Serialize ID allocation, revision checks, writes and audit records across processes.
  const write = (fn) =>
    strapi.db.transaction(async ({ trx }) => {
      await trx.raw(
        "SELECT pg_advisory_xact_lock(hashtext('certymentor:editorial'))",
      );
      return fn();
    });

  async function seed() {
    await write(async () => {
      if (await questions.count()) return;
      const { items, history } = importRows(
        resolve(strapi.dirs.app.root, 'data/cms.sqlite'),
      );
      await questions.createMany({ data: items });
      const initial = items
        .filter((item) => item.revision === 1 && item.editor === 'manifest')
        .map((item) => ({
          code: item.code,
          revision: 1,
          actor: 'manifest',
          action: 'import',
          recorded: new Date(),
          snapshot: item.working,
        }));
      const entries = initial.concat(history);
      for (let i = 0; i < entries.length; i += 250) {
        await changes.createMany({ data: entries.slice(i, i + 250) });
      }
    });
  }

  async function detail(code) {
    const item = await questions.findOne({ where: { code } });
    if (!item) throw new Problem(404, 'Question not found.');
    const history = await changes.findMany({
      where: { code },
      select: ['revision', 'actor', 'action', 'note', 'recorded'],
      orderBy: { revision: 'desc' },
    });
    return {
      id: code,
      stage: item.stage,
      revision: item.revision,
      editor: item.editor,
      question: item.working,
      published: item.live,
      online: Boolean(item.live),
      history: history.map((h) => ({ ...h, created: h.recorded })),
    };
  }

  async function change(user, body) {
    return write(async () => {
      const creating = body.id === 'new' && body.action === 'save';
      let code = body.id;
      if (creating) {
        const rows = await questions.findMany({ select: ['code'] });
        code =
          'q' +
          (rows.reduce(
            (max, row) => Math.max(max, Number(row.code.slice(1))),
            0,
          ) +
            1);
      }
      if (typeof code !== 'string' || !/^q\d+$/.test(code))
        throw new Problem(400, 'Invalid question ID.');
      const old = creating
        ? { id: code, revision: 0, stage: 'draft', published: null }
        : await detail(code);
      if (body.action === 'restore') {
        if (!Number.isSafeInteger(body.restoreRevision))
          throw new Problem(400, 'Invalid revision.');
        const entry = await changes.findOne({
          where: { code, revision: body.restoreRevision },
        });
        if (!entry) throw new Problem(404, 'Unknown revision.');
        body = {
          ...body,
          question: entry.snapshot,
          note: 'Restored revision ' + entry.revision,
        };
      }
      const { note, ...data } = transition(user, old, body, domains);
      if (creating) await questions.create({ data: { code, ...data } });
      else await questions.update({ where: { code }, data });
      await changes.create({
        data: {
          code,
          revision: data.revision,
          actor: user.name,
          action: body.action,
          recorded: new Date(),
          note,
          snapshot: data.working,
        },
      });
      return detail(code);
    });
  }

  async function list() {
    const rows = await questions.findMany({
      select: ['code', 'stage', 'revision', 'working', 'live'],
    });
    return rows
      .map((row) => ({
        id: row.code,
        stage: row.stage,
        revision: row.revision,
        online: Boolean(row.live),
        text: row.working.text,
        domain: row.working.domain,
      }))
      .sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
  }

  async function feed() {
    const rows = await questions.findMany({
      select: ['live'],
      where: { live: { $notNull: true } },
      orderBy: { id: 'asc' },
    });
    return rows.map(({ live: question }) => ({
      status: 'published',
      verificationStatus: 'verified',
      citationUrl: question.citation.url,
      question,
    }));
  }
  return { seed, detail, change, list, feed };
}
module.exports = { bank, domains, importRows };
