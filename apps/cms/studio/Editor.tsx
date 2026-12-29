'use client';
import { Eye, Plus, X, Send, Save } from 'lucide-react';
import { useAuth, useDocumentInfo } from '@payloadcms/ui';
import { useEffect, useRef, useState } from 'react';
import { assets, slug } from './assets';
import { Lesson } from './Lesson';

type Row = Record<string, any>;
type Choice = { id: string; text: string };
const id = (v: any) => (typeof v === 'object' ? v?.id : v);
const getRows = async (path: string) => {
  const rows: Row[] = [];
  let page = 1;
  while (page) {
    const result = await fetch(
      '/api/' + path + '?limit=100&depth=1&page=' + page,
    );
    if (!result.ok) throw Error('Could not load curriculum. Refresh to retry.');
    const data = await result.json();
    rows.push(...data.docs);
    page = data.nextPage;
  }
  return rows;
};
function initial(doc: Row, question: boolean) {
  const common = {
    certification: id(doc.certification) ?? '',
    revision: doc.revision,
    action: 'save',
    note: '',
  };
  if (!question)
    return {
      ...common,
      title: doc.title ?? '',
      description: doc.description ?? '',
      kind: doc.kind ?? 'lesson',
      resourceKey: doc.resourceKey ?? '',
      body: doc.body ?? '',
      topics: (doc.topics ?? []).map(id),
    };
  return {
    ...common,
    code: doc.code,
    text: doc.text ?? '',
    domain: doc.domain ?? '',
    topic: doc.topic ?? '',
    taskStatement: doc.taskStatement ?? '',
    difficulty: doc.difficulty ?? 'medium',
    concept: doc.concept ?? '',
    rewardPoints: doc.rewardPoints ?? 0,
    options:
      doc.options ?? ['A', 'B', 'C', 'D'].map((id) => ({ id, text: '' })),
    answer: doc.answer ?? [],
    explanation: doc.explanation ?? {},
    citation: doc.citation ?? {},
    examTip: doc.examTip ?? '',
    commonTrap: doc.commonTrap ?? '',
  };
}
export function Editor() {
  const {
    id: docId,
    initialData,
    collectionSlug,
    isLocked,
  } = useDocumentInfo();
  const { user } = useAuth();
  const question = collectionSlug === 'questions';
  const [doc, setDoc] = useState<Row>(initialData ?? {});
  const [form, setForm] = useState<Row>(() =>
    initial(initialData ?? {}, question),
  );
  const [exams, setExams] = useState<Row[]>([]),
    [domains, setDomains] = useState<Row[]>([]),
    [topics, setTopics] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false),
    [dirty, setDirty] = useState(false),
    [message, setMessage] = useState(''),
    [error, setError] = useState(''),
    [preview, setPreview] = useState(false);
  const [attempt, setAttempt] = useState<string[]>([]),
    [checked, setChecked] = useState(false);
  const [multi, setMulti] = useState(form.answer?.length > 1);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    Promise.all([
      getRows('certifications'),
      getRows('domains'),
      getRows('topics'),
    ])
      .then(([c, d, t]) => {
        setExams(c);
        setDomains(d);
        setTopics(t);
      })
      .catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const stage = doc.stage || doc.visibility || 'draft';
  const compareRelease =
    question && ['review', 'approved'].includes(stage) && doc.live;
  const role = user?.role;
  const write = ['admin', 'author'].includes(role);
  const [solo, setSolo] = useState(false);
  useEffect(() => {
    if (role !== 'admin') return;
    fetch('/api/approval-policies/status', { cache: 'no-store' })
      .then(async (response) => (response.ok ? response.json() : null))
      .then((policy) => setSolo(Boolean(policy?.expiresAt)))
      .catch(() => setSolo(false));
  }, [role]);
  const review = ['admin', 'reviewer'].includes(role);
  const publish = ['admin', 'publisher'].includes(role);
  const editable = write && ['draft', 'published'].includes(stage) && !isLocked;
  const own = doc.editor === (question ? 'user:' : '') + user?.id;
  const url = '/admin/collections/' + collectionSlug;
  const examDomains = domains
    .filter((d) => id(d.certification) === form.certification)
    .sort((a, b) => a.number - b.number);
  const domain = examDomains.find((d) => d.number === form.domain);
  const choices: Choice[] = form.options ?? [];
  const answer: string[] = form.answer ?? [];
  const availableAssets = assets[form.kind as keyof typeof assets] ?? [];
  useEffect(() => {
    const shortcuts = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        e.stopPropagation();
        if (editable && !busy) void send('save');
      }
    };
    window.addEventListener('keydown', shortcuts, true);
    return () => window.removeEventListener('keydown', shortcuts, true);
  });
  const patch = (values: Row) => {
    setForm((prev: Row) => ({ ...prev, ...values }));
    setDirty(true);
    setError('');
    setMessage('');
  };
  const [target, setTarget] = useState(docId);
  const change = (name: string, value: any) => patch({ [name]: value });
  function setOption(option: Choice, value: string) {
    change(
      'options',
      choices.map((c) => (c.id === option.id ? { ...c, text: value } : c)),
    );
  }
  function selectAnswer(values: string[], choice: string) {
    return multi
      ? values.includes(choice)
        ? values.filter((a) => a !== choice)
        : [...values, choice]
      : [choice];
  }
  function removeOption(key: string) {
    const wrong = { ...form.explanation.whyOthersWrong };
    delete wrong[key];
    patch({
      options: choices.filter((c) => c.id !== key),
      answer: answer.filter((x) => x !== key),
      explanation: { ...form.explanation, whyOthersWrong: wrong },
    });
  }
  async function send(action: string) {
    setBusy(true);
    setError('');
    setMessage('');
    let current = target;
    try {
      if (action === 'clearHold' || (action === 'approve' && own)) {
        if (!form.note.trim()) throw Error('Enter a reason in Editorial note.');
        if (
          !confirm(
            action === 'clearHold'
              ? 'Lift the publication hold on this revision? Publishing is a separate action.'
              : 'Approve your own revision? This exception will be audited.',
          )
        )
          return;
      }
      let values = { ...form };
      if (question) {
        if (!values.text.trim())
          throw Error('Write the question before saving.');
        values.certification = values.certification || null;
        values.domain = values.domain || null;
        if (action === 'submit') {
          if (
            !values.certification ||
            !values.domain ||
            !values.topic ||
            !domain?.tasks.some((t: Row) => t.code === values.taskStatement)
          )
            throw Error(
              'Choose a certification, domain, topic and task before review.',
            );
          if (
            choices.length < 2 ||
            choices.some((c) => !c.text.trim()) ||
            !answer.length ||
            answer.length === choices.length
          )
            throw Error(
              'Complete the answer choices and mark the correct answers. Leave at least one incorrect choice.',
            );
          if (
            !values.explanation.summary?.trim() ||
            !values.citation.url?.startsWith('https://')
          )
            throw Error(
              'Add an explanation and an HTTPS source before review.',
            );
        }
        values.concept = values.concept || values.topic;
        values.explanation = {
          ...values.explanation,
          whyCorrect:
            values.explanation.whyCorrect || values.explanation.summary,
        };
      } else if (
        !values.title.trim() ||
        !values.certification ||
        !values.topics.length ||
        (!values.resourceKey && values.kind !== 'lesson')
      )
        throw Error(
          'Choose a certification, topic and resource, and enter a title.',
        );
      if (action === 'return' && !values.note.trim())
        throw Error('Add a note explaining the changes needed.');
      for (const step of action === 'submit' &&
      (dirty || !current || stage === 'published')
        ? ['save', 'submit']
        : [action]) {
        const res = await fetch(
          '/api/' +
            collectionSlug +
            (current ? '/' + current : '') +
            '?depth=0',
          {
            method: current ? 'PATCH' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...values, action: step }),
          },
        );
        const data = await res.json();
        if (!res.ok)
          throw Error(
            data.errors?.[0]?.data?.errors?.[0]?.message ||
              data.errors?.[0]?.message ||
              'Save failed. Please retry.',
          );
        const saved = data.doc;
        current = saved.id;
        setTarget(current);
        setDoc(saved);
        setDirty(false);
        values = initial(saved, question);
        setForm(values);
      }
      setMessage(
        action === 'save'
          ? 'Draft saved'
          : action === 'submit'
            ? 'Sent for review'
            : 'Saved',
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      if (!target && current)
        window.history.replaceState(null, '', url + '/' + current);
    }
  }
  const button = (label: string, action: string, primary = false) => (
    <button
      className={'cm-btn ' + (primary ? 'primary' : '')}
      disabled={busy || isLocked}
      onClick={() => send(action)}
    >
      {action === 'submit' ? (
        <Send size={16} aria-hidden="true" />
      ) : action === 'save' ? (
        <Save size={16} aria-hidden="true" />
      ) : null}
      {label}
    </button>
  );
  const previewButton = (
    <button
      className="cm-btn"
      onClick={() => {
        setAttempt([]);
        setChecked(false);
        setPreview(true);
        dialog.current?.showModal();
      }}
    >
      <Eye size={17} aria-hidden="true" /> Open preview
    </button>
  );
  return (
    <main className="cm">
      <div className="cm-head">
        <div>
          <div className="cm-crumb">
            <a href={url}>{question ? 'Question bank' : 'Study materials'}</a> /{' '}
            {doc.code || form.title || 'New draft'}
          </div>
          <div className="cm-tools">
            <span className="cm-chip">{stage}</span>
            <small>
              {busy
                ? 'Saving…'
                : dirty
                  ? 'Unsaved changes'
                  : message ||
                    (target ? 'Revision ' + doc.revision : 'New draft')}
            </small>
            {target && <a href={url + '/' + target + '/versions'}>History</a>}
          </div>
        </div>
        <div className="cm-tools">
          {editable && button('Save draft', 'save')}
          {editable && button('Send to review', 'submit', true)}
          {review &&
            ['review', 'approved'].includes(stage) &&
            button('Return for edits', 'return')}
          {review &&
            stage === 'review' &&
            (!own || solo) &&
            button(own ? 'Self-approve' : 'Approve', 'approve', true)}
          {role === 'admin' &&
            stage === 'approved' &&
            !doc.releaseCleared &&
            button('Lift hold', 'clearHold')}
          {publish &&
            doc.releaseCleared &&
            stage === 'approved' &&
            button('Publish', 'publish', true)}
          {publish && (question ? doc.live : stage === 'published') && (
            <button
              disabled={busy || isLocked}
              className="cm-btn"
              onClick={() => {
                if (confirm('Withdraw the live copy?')) send('withdraw');
              }}
            >
              Withdraw
            </button>
          )}
        </div>
      </div>
      <h1>
        {target ? 'Edit' : 'New'} {question ? 'question' : 'study material'}
      </h1>
      {error && (
        <p className="cm-error" role="alert">
          {error}
        </p>
      )}
      {isLocked && (
        <p className="cm-error">Another editor is working on this item.</p>
      )}
      {stage === 'approved' && !doc.releaseCleared && (
        <p className="cm-warning">
          Publication on hold. An administrator must enter a reason and lift the
          hold before publishing.
        </p>
      )}
      {solo && (
        <p className="cm-warning">
          Solo approval enabled. Self-approval requires an editorial note.
        </p>
      )}
      {stage === 'review' && own && !solo && (
        <p className="cm-warning">
          Waiting for a different reviewer to approve this revision.
        </p>
      )}
      {compareRelease && (
        <section className="cm-panel cm-stack">
          <a href="/admin?queue=1&filter=questions">Question review queue</a>
          <p>
            Published · {doc.live.taskStatement} · {doc.live.topic}
          </p>
          <p>
            Proposed · {doc.taskStatement} · {doc.topic}
          </p>
          {doc.live.answer.join(', ') !== doc.answer.join(', ') && (
            <p>
              Answer change · {doc.live.answer.join(', ')} to{' '}
              {doc.answer.join(', ')}
            </p>
          )}
          {doc.note && <p>{doc.note}</p>}
        </section>
      )}
      {doc.needsMappingReview && doc.taskStatement && (
        <p className="cm-warning">
          Task {doc.taskStatement} does not match this domain. Verify the
          mapping before submitting.
        </p>
      )}
      <div className="cm-layout">
        <div className="cm-stack">
          <fieldset disabled={!editable || busy} className="cm-stack">
            {question ? (
              <>
                <section className="cm-panel">
                  <label>
                    Question
                    <textarea
                      rows={3}
                      placeholder="Write your question…"
                      value={form.text}
                      onChange={(e) => change('text', e.target.value)}
                    />
                  </label>
                </section>
                <section className="cm-panel cm-stack">
                  <div className="cm-head">
                    <h2>Answer choices</h2>
                    <label className="cm-inline">
                      <input
                        type="checkbox"
                        checked={multi}
                        onChange={(e) => {
                          setMulti(e.target.checked);
                          if (!e.target.checked)
                            change('answer', answer.slice(0, 1));
                        }}
                      />
                      Multiple correct answers
                    </label>
                  </div>
                  <small>
                    Mark the correct {multi ? 'answers' : 'answer'}.
                  </small>
                  {choices.map((c) => (
                    <div
                      className={
                        'cm-option ' + (answer.includes(c.id) ? 'selected' : '')
                      }
                      key={c.id}
                    >
                      <input
                        type={multi ? 'checkbox' : 'radio'}
                        aria-label={'Correct answer ' + c.id}
                        checked={answer.includes(c.id)}
                        onChange={() =>
                          change('answer', selectAnswer(answer, c.id))
                        }
                      />
                      <input
                        type="text"
                        aria-label={'Answer ' + c.id}
                        value={c.text}
                        placeholder={'Option ' + c.id}
                        onChange={(e) => setOption(c, e.target.value)}
                      />
                      {choices.length > 2 && (
                        <button
                          aria-label={'Remove ' + c.id}
                          onClick={() => removeOption(c.id)}
                        >
                          <X size={17} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  ))}
                  {choices.length < 8 && (
                    <button
                      className="cm-btn add"
                      onClick={() =>
                        change('options', [
                          ...choices,
                          {
                            id: 'ABCDEFGH'
                              .split('')
                              .find((x) => !choices.some((c) => c.id === x)),
                            text: '',
                          },
                        ])
                      }
                    >
                      <Plus size={17} aria-hidden="true" /> Add option
                    </button>
                  )}
                </section>
                <section className="cm-panel cm-stack">
                  <label>
                    Explanation
                    <textarea
                      rows={3}
                      value={form.explanation.summary ?? ''}
                      onChange={(e) =>
                        change('explanation', {
                          ...form.explanation,
                          summary: e.target.value,
                        })
                      }
                    />
                  </label>
                  <label>
                    Source URL
                    <input
                      type="url"
                      placeholder="https://"
                      value={form.citation.url ?? ''}
                      onChange={(e) =>
                        change('citation', {
                          ...form.citation,
                          url: e.target.value,
                        })
                      }
                    />
                  </label>
                  <details>
                    <summary>Detailed feedback & exam tips</summary>
                    <div className="cm-stack">
                      {['concept', 'examTip', 'commonTrap'].map((k, i) => (
                        <label key={k}>
                          {['Concept', 'Exam tip', 'Common trap'][i]}
                          <input
                            value={form[k]}
                            onChange={(e) => change(k, e.target.value)}
                          />
                        </label>
                      ))}
                      <label>
                        Why the answer is correct
                        <textarea
                          value={form.explanation.whyCorrect ?? ''}
                          onChange={(e) =>
                            change('explanation', {
                              ...form.explanation,
                              whyCorrect: e.target.value,
                            })
                          }
                        />
                      </label>
                      {choices
                        .filter((c) => !answer.includes(c.id))
                        .map((c) => (
                          <label key={c.id}>
                            Why {c.id} is incorrect
                            <textarea
                              value={
                                form.explanation.whyOthersWrong?.[c.id] ?? ''
                              }
                              onChange={(e) =>
                                change('explanation', {
                                  ...form.explanation,
                                  whyOthersWrong: {
                                    ...form.explanation.whyOthersWrong,
                                    [c.id]: e.target.value,
                                  },
                                })
                              }
                            />
                          </label>
                        ))}
                      <label>
                        Source excerpt
                        <textarea
                          value={form.citation.excerpt ?? ''}
                          onChange={(e) =>
                            change('citation', {
                              ...form.citation,
                              excerpt: e.target.value,
                            })
                          }
                        />
                      </label>
                    </div>
                  </details>
                </section>
              </>
            ) : (
              <section className="cm-panel cm-stack">
                <label>
                  Title
                  <input
                    value={form.title}
                    onChange={(e) => change('title', e.target.value)}
                  />
                </label>
                <label>
                  Description
                  <textarea
                    value={form.description}
                    onChange={(e) => change('description', e.target.value)}
                  />
                </label>
                {form.kind === 'lesson' ? (
                  <>
                    <Lesson
                      body={form.body}
                      readonly={!editable}
                      change={(value) => change('body', value)}
                    />
                    <small>
                      Automatic identifier ·{' '}
                      {form.resourceKey || slug(form.title)}
                    </small>
                  </>
                ) : (
                  <label>
                    Linked resource
                    <select
                      disabled={!!target}
                      value={form.resourceKey}
                      onChange={(e) => change('resourceKey', e.target.value)}
                    >
                      <option value="">Select resource</option>
                      {availableAssets.map((a) => (
                        <option key={a.value} value={a.value}>
                          {a.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </section>
            )}
          </fieldset>
          <section className="cm-panel cm-stack">
            {!compareRelease && doc.note && <p>Previous note · {doc.note}</p>}
            <label>
              Editorial note
              <textarea
                rows={2}
                value={form.note}
                onChange={(e) => change('note', e.target.value)}
              />
            </label>
          </section>
        </div>
        <aside className="cm-panel cm-stack">
          <fieldset className="cm-stack" disabled={!editable || busy}>
            <label>
              Certification
              <select
                disabled={question ? !!doc.live : !!target}
                value={form.certification}
                onChange={(e) =>
                  patch({
                    certification: Number(e.target.value) || '',
                    ...(question
                      ? { domain: '', topic: '', taskStatement: '' }
                      : { topics: [] }),
                  })
                }
              >
                <option value="">Choose certification</option>
                {exams.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.title} · {x.code}
                  </option>
                ))}
              </select>
            </label>
            {question ? (
              <>
                <label>
                  Domain
                  <select
                    disabled={!form.certification}
                    value={form.domain}
                    onChange={(e) =>
                      patch({
                        domain: Number(e.target.value) || '',
                        topic: '',
                        taskStatement: '',
                      })
                    }
                  >
                    <option value="">Choose later</option>
                    {examDomains.map((d) => (
                      <option key={d.id} value={d.number}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Topic
                  <select
                    disabled={!domain}
                    value={form.topic}
                    onChange={(e) => change('topic', e.target.value)}
                  >
                    <option value="">Choose later</option>
                    {domain?.topics.map((t: Row) => (
                      <option key={t.id}>{t.name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Task statement
                  <select
                    disabled={!domain}
                    value={form.taskStatement}
                    onChange={(e) => change('taskStatement', e.target.value)}
                  >
                    <option value="">Choose later</option>
                    {domain?.tasks.map((t: Row) => (
                      <option key={t.code} value={t.code}>
                        {t.code} · {t.statement}
                      </option>
                    ))}
                  </select>
                </label>
                <small>Curriculum details are optional until review.</small>
                <label>
                  Difficulty
                  <select
                    value={form.difficulty}
                    onChange={(e) => change('difficulty', e.target.value)}
                  >
                    {['easy', 'medium', 'hard'].map((x) => (
                      <option value={x} key={x}>
                        {x[0].toUpperCase() + x.slice(1)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Reward points
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.rewardPoints}
                    onChange={(e) =>
                      change('rewardPoints', Number(e.target.value))
                    }
                  />
                </label>
              </>
            ) : (
              <>
                <label>
                  Material type
                  <select
                    value={form.kind}
                    disabled={!!target}
                    onChange={(e) =>
                      patch({ kind: e.target.value, resourceKey: '' })
                    }
                  >
                    <option value="lesson">Article</option>
                    <option value="cheat-sheet">Cheat sheet</option>
                    <option value="diagram">Diagram</option>
                  </select>
                </label>
                <h2>Topics</h2>
                {!form.certification && (
                  <small>Choose a certification first.</small>
                )}
                {topics
                  .filter((t) => id(t.certification) === form.certification)
                  .map((t) => (
                    <label className="cm-inline" key={t.id}>
                      <input
                        type="checkbox"
                        checked={form.topics.includes(t.id)}
                        onChange={(e) =>
                          change(
                            'topics',
                            e.target.checked
                              ? [...form.topics, t.id]
                              : form.topics.filter((x: number) => x !== t.id),
                          )
                        }
                      />
                      {t.name}
                    </label>
                  ))}
              </>
            )}
          </fieldset>
          <hr />
          <h2>Learner preview</h2>
          {previewButton}
        </aside>
      </div>
      <dialog
        ref={dialog}
        onClose={() => setPreview(false)}
        className="cm-panel"
      >
        <div className="cm-head">
          <small>LEARNER PREVIEW</small>
          <button className="cm-btn" onClick={() => dialog.current?.close()}>
            Close
          </button>
        </div>
        {preview && (
          <div className="cm-stack">
            <h2>{question ? form.text : form.title}</h2>
            {question ? (
              <>
                {choices.map((c) => (
                  <label key={c.id} className="cm-option">
                    <input
                      type={multi ? 'checkbox' : 'radio'}
                      checked={attempt.includes(c.id)}
                      onChange={() => {
                        setChecked(false);
                        setAttempt(selectAnswer(attempt, c.id));
                      }}
                    />
                    {c.text}
                  </label>
                ))}
                <button
                  className="cm-btn primary"
                  disabled={!attempt.length}
                  onClick={() => setChecked(true)}
                >
                  Check answer
                </button>
                {checked && (
                  <p>
                    {attempt.length === answer.length &&
                    answer.every((a) => attempt.includes(a))
                      ? 'Correct.'
                      : 'Try again.'}{' '}
                    {form.explanation.summary}
                  </p>
                )}
              </>
            ) : (
              <>
                <p>{form.description}</p>
                {form.kind === 'lesson' ? (
                  <Lesson readonly body={form.body} change={() => {}} />
                ) : (
                  <p>
                    Linked resource ·{' '}
                    {
                      availableAssets.find((a) => a.value === form.resourceKey)
                        ?.label
                    }
                  </p>
                )}
              </>
            )}
          </div>
        )}
      </dialog>
    </main>
  );
}
