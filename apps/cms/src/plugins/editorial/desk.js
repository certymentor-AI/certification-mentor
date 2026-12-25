export function mountDesk(root, client) {
  const $ = (s) => root.querySelector(s);
  const make = (tag, content = '', cls = '') => {
    const el = document.createElement(tag);
    el.textContent = content;
    el.className = cls;
    return el;
  };
  const stages = {
    draft: 'Draft',
    review: 'In review',
    approved: 'Approved',
    published: 'Published',
  };
  let user,
    items,
    domains,
    current,
    dirty = false,
    busy = false;
  function notice(message = '') {
    $('#notice').textContent = message;
    $('#notice').hidden = !message;
  }
  async function run(fn) {
    if (busy) return;
    busy = true;
    notice();
    try {
      await fn();
    } catch (e) {
      notice(e.response?.data?.error?.message || e.message);
    } finally {
      busy = false;
    }
  }
  async function request(path = '', body) {
    const url = '/editorial/items' + path;
    const response = body
      ? await client.post(url, body)
      : await client.get(url);
    return response.data;
  }
  function discard() {
    return !dirty || confirm('Discard unsaved edits?');
  }
  const warn = (e) => {
    if (dirty) e.preventDefault();
  };
  window.addEventListener('beforeunload', warn);
  function badge(row) {
    return make(
      'span',
      stages[row.stage] +
        (row.online && row.stage !== 'published' ? ' · Live copy' : ''),
      'badge ' + row.stage,
    );
  }
  async function load(id) {
    const data = await request();
    ({ items, user, domains } = data);
    $('#identity').textContent = user.name + ' · ' + user.roles.join(', ');
    $('#create').hidden = !user.roles.includes('author');
    if ($('#domain').options.length === 1)
      for (const d of domains) $('#domain').add(new Option(d.name, d.number));
    await openItem(id || items[0]?.id);
  }
  async function openItem(id) {
    const item =
      id && id !== 'new'
        ? await request('/' + id)
        : { id: 'new', stage: 'draft', revision: 0, history: [] };
    current = item;
    dirty = false;
    renderList();
    edit(item);
  }
  function renderList() {
    const search = $('#search').value.trim().toLowerCase();
    const rows = items.filter(
      (r) =>
        (!$('#domain').value || r.domain === Number($('#domain').value)) &&
        (!$('#stage').value || r.stage === $('#stage').value) &&
        (r.id + ' ' + r.text).toLowerCase().includes(search),
    );
    $('#count').textContent =
      rows.length + ' of ' + items.length + ' questions';
    const list = $('#list');
    list.replaceChildren();
    for (const r of rows) {
      const entry = make('button', r.id.toUpperCase());
      entry.setAttribute('aria-current', String(current.id === r.id));
      entry.append(badge(r), make('p', r.text));
      entry.onclick = () => {
        if (discard()) run(() => openItem(r.id));
      };
      list.append(entry);
    }
  }
  for (const s of ['#search', '#domain', '#stage']) $(s).oninput = renderList;
  $('#reload').onclick = () => {
    if (discard()) run(() => load(current.id));
  };
  $('#create').onclick = () => {
    if (discard()) run(() => openItem('new'));
  };
  function edit(item) {
    const root = $('#editor');
    root.replaceChildren();
    const q = item.question || {
      options: ['A', 'B', 'C', 'D'].map((id) => ({ id })),
      answer: [],
      difficulty: 'medium',
    };
    const editable =
      user.roles.includes('author') &&
      ['draft', 'published'].includes(item.stage);
    const title = make(
      'h2',
      item.id === 'new'
        ? 'New question'
        : item.id.toUpperCase() + ' · Revision ' + item.revision,
    );
    title.append(badge(item));
    root.append(title);
    const form = make('form');
    root.append(form);
    form.onsubmit = (e) => e.preventDefault();
    const actions = make('div', '', 'actions');
    const changed = () => {
      dirty = true;
      root.querySelectorAll('[data-clean]').forEach((b) => (b.disabled = true));
    };
    form.oninput = changed;
    const grid = () => {
      const group = make('div', '', 'grid');
      form.append(group);
      return group;
    };
    function field(label, value = '', parent = form, type = 'input') {
      const wrap = make('label', label),
        el = make(type);
      el.value = value;
      el.disabled = !editable;
      wrap.append(el);
      parent.append(wrap);
      return el;
    }
    function fill(el, values, value) {
      el.replaceChildren();
      for (const [key, label] of values)
        el.add(new Option(label, key, false, key === value));
    }
    const group = grid();
    const domain = field('Domain', '', group, 'select'),
      topic = field('Topic', '', group, 'select');
    const task = field('Task statement', '', group, 'select'),
      difficulty = field('Difficulty', '', group, 'select');
    fill(
      domain,
      domains.map((d) => [d.number, d.number + ' · ' + d.name]),
      q.domain,
    );
    fill(
      difficulty,
      ['easy', 'medium', 'hard'].map((s) => [s, s]),
      q.difficulty,
    );
    function topics() {
      const d = domains.find((d) => d.number === Number(domain.value));
      fill(
        topic,
        d.topics.map((t) => [t, t]),
        q.topic,
      );
      const values = d.taskStatements.map((t) => [
        t.id,
        t.id + ' · ' + t.statement,
      ]);
      if (
        q.domain === d.number &&
        !values.some(([id]) => id === q.taskStatement)
      )
        values.push([q.taskStatement, q.taskStatement + ' · Legacy mapping']);
      fill(task, values, q.taskStatement);
    }
    domain.onchange = topics;
    topics();
    const concept = field('Concept', q.concept);
    const prompt = field('Question', q.text, form, 'textarea');
    form.append(
      make('h3', 'Answer options'),
      make('p', 'Check every correct answer.'),
    );
    const options = make('div');
    form.append(options);
    const entries = new Map();
    function add(o) {
      const container = make('div'),
        row = make('div', '', 'option');
      const box = make('input');
      box.type = 'checkbox';
      box.checked = q.answer.includes(o.id);
      box.disabled = !editable;
      box.setAttribute('aria-label', 'Correct ' + o.id);
      const input = make('input');
      input.value = o.text || '';
      input.disabled = !editable;
      input.setAttribute('aria-label', 'Option ' + o.id);
      row.append(box, make('strong', o.id), input);
      container.append(row);
      const why = field(
        'Why ' + o.id + ' is incorrect',
        q.explanation?.whyOthersWrong?.[o.id],
        container,
      );
      why.parentElement.hidden = box.checked;
      box.onchange = () => (why.parentElement.hidden = box.checked);
      if (editable) {
        const remove = make('button', 'Remove');
        remove.type = 'button';
        remove.onclick = () => {
          entries.delete(o.id);
          container.remove();
          changed();
        };
        row.append(remove);
      }
      entries.set(o.id, { input, box, why });
      options.append(container);
    }
    q.options.forEach(add);
    if (editable) {
      const more = make('button', '＋ Add option');
      more.type = 'button';
      more.onclick = () => {
        const id = [...'ABCDEFGH'].find((k) => !entries.has(k));
        if (id) {
          add({ id });
          changed();
        }
      };
      form.append(more);
    }
    form.append(make('h3', 'Explanation and evidence'));
    const summary = field('Summary', q.explanation?.summary, form, 'textarea');
    const correct = field(
      'Why the answer is correct',
      q.explanation?.whyCorrect,
      form,
      'textarea',
    );
    const url = field('Citation URL', q.citation?.url);
    if (q.citation) {
      const link = make('a', 'Check source ↗');
      link.href = q.citation.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      form.append(link);
    }
    const excerpt = field(
      'Source excerpt',
      q.citation?.excerpt,
      form,
      'textarea',
    );
    const tip = field('Exam tip', q.examTip),
      trap = field('Common trap', q.commonTrap);
    function draft() {
      const rows = Array.from(entries);
      return {
        domain: Number(domain.value),
        topic: topic.value,
        taskStatement: task.value,
        difficulty: difficulty.value,
        concept: concept.value,
        text: prompt.value,
        options: rows.map(([id, o]) => ({ id, text: o.input.value })),
        answer: rows.filter(([, o]) => o.box.checked).map(([id]) => id),
        explanation: {
          summary: summary.value,
          whyCorrect: correct.value,
          whyOthersWrong: Object.fromEntries(
            rows.map(([id, o]) => [id, o.why.value]),
          ),
        },
        examTip: tip.value,
        commonTrap: trap.value,
        citation: { url: url.value, excerpt: excerpt.value },
      };
    }
    if (item.published && item.stage !== 'published') {
      const copy = make('details');
      copy.append(
        make('summary', 'View current live version'),
        make('pre', JSON.stringify(item.published, null, 2)),
      );
      root.append(copy);
    }
    const note = field('Editorial note', '', root);
    note.disabled = false;
    root.append(actions);
    function action(label, name, primary = true, restoreRevision) {
      const btn = make('button', label, primary ? 'primary' : '');
      if (name !== 'save') btn.dataset.clean = 'true';
      btn.onclick = () =>
        run(async () => {
          if (
            ['withdraw', 'publish', 'restore'].includes(name) &&
            !confirm(label + ' ' + item.id + '?')
          )
            return;
          const result = await request('', {
            id: item.id,
            revision: item.revision,
            action: name,
            restoreRevision,
            note: note.value,
            question: name === 'save' ? draft() : undefined,
          });
          dirty = false;
          await load(result.item.id);
          notice(
            result.item.id.toUpperCase() +
              ' · ' +
              stages[result.item.stage] +
              (result.webhook && result.webhook !== 'sent'
                ? ' · Cache notification ' +
                  result.webhook +
                  '. Allow five minutes for refresh.'
                : ''),
          );
        });
      if (restoreRevision) root.append(btn);
      else actions.append(btn);
    }
    if (editable) action('Save draft', 'save');
    if (
      user.roles.includes('author') &&
      item.stage === 'draft' &&
      item.revision
    )
      action('Submit for review', 'submit', false);
    if (user.roles.includes('reviewer') && item.stage === 'review')
      action('Verify and approve', 'approve');
    if (
      user.roles.includes('reviewer') &&
      ['review', 'approved'].includes(item.stage)
    )
      action('Request changes', 'return', false);
    if (user.roles.includes('publisher') && item.stage === 'approved')
      action('Publish', 'publish');
    if (user.roles.includes('publisher') && item.online)
      action('Withdraw live copy', 'withdraw', false);
    root.append(make('h3', 'Activity'));
    for (const h of item.history) {
      root.append(
        make(
          'p',
          h.created +
            ' UTC · ' +
            h.actor +
            ' · ' +
            h.action +
            (h.note ? ' — ' + h.note : ''),
        ),
      );
      if (editable)
        action(
          'Restore revision ' + h.revision + ' as draft',
          'restore',
          false,
          h.revision,
        );
    }
    if (!item.history.length)
      root.append(
        make(
          'p',
          item.revision
            ? 'Imported from verified manifest.'
            : 'Save your first draft to begin.',
        ),
      );
  }

  run(() => load());
  return () => window.removeEventListener('beforeunload', warn);
}
