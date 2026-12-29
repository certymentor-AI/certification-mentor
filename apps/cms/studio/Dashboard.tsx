import { ArrowRight, Plus } from 'lucide-react';
import type { PayloadRequest, Where } from 'payload';
import { soloPolicy } from '../safeguards';
import { Icon } from './Icons';
export async function Dashboard({
  initPageResult: { req },
  searchParams,
}: {
  initPageResult: { req: PayloadRequest };
  searchParams: Record<string, string>;
}) {
  const { payload, user } = req;
  if (!user) return null;
  if (user.role === 'support')
    return (
      <main className="cm">
        <h1>Support</h1>
        <p>Content editing and review are restricted to editorial staff.</p>
      </main>
    );
  const solo = await soloPolicy(req);
  const base = { req, overrideAccess: false, depth: 0 };
  const count = async (collection: string, where?: Where) =>
    (await payload.count({ ...base, collection, where })).totalDocs;
  const url = (slug: string) => '/admin/collections/' + slug;
  const pending = { stage: { in: ['review', 'approved'] } };
  const mismatch = { needsMappingReview: { equals: true } };
  const [flagged, inReview, materialReview] = await Promise.all([
    count('questions', mismatch),
    count('questions', pending),
    count('study-materials', pending),
  ]);
  if (searchParams.queue) {
    const requested = searchParams.filter;
    const filter = ['mapping', 'questions', 'materials'].includes(requested)
      ? requested
      : flagged
        ? 'mapping'
        : materialReview && !inReview
          ? 'materials'
          : 'questions';
    const collection = filter === 'materials' ? 'study-materials' : 'questions';
    const result = await payload.find({
      ...base,
      collection,
      where: filter === 'mapping' ? mismatch : pending,
      page: Math.max(1, Number.parseInt(searchParams.p) || 1),
      limit: 15,
      sort: '-updatedAt',
    });
    const link = '/admin?queue=1&filter=' + filter;
    return (
      <main className="cm">
        <div className="cm-head">
          <h1>Review queue</h1>
          <a href="/admin">Back to dashboard</a>
        </div>
        <div className="cm-tools">
          {[
            ['mapping', 'Mapping issues', flagged],
            ['questions', 'Questions', inReview],
            ['materials', 'Study materials', materialReview],
          ].map(([id, label, n]) => (
            <a
              className={'cm-btn ' + (filter === id ? 'primary' : '')}
              key={id}
              href={'/admin?queue=1&filter=' + id}
            >
              {label} · {n}
            </a>
          ))}
        </div>
        <section className="cm-panel">
          {!result.docs.length && <p>No items waiting here.</p>}
          {result.docs.map((doc) => (
            <a
              className="cm-item"
              key={doc.id}
              href={url(collection) + '/' + doc.id}
            >
              <Icon
                name={collection === 'questions' ? 'Questions' : 'Materials'}
              />
              <span>
                <small>
                  {doc.code}{' '}
                  {filter === 'mapping'
                    ? ' · Domain ' +
                      doc.domain +
                      ' · Check task ' +
                      doc.taskStatement
                    : ' · ' + doc.stage}
                  {filter === 'questions' && ' · Task ' + doc.taskStatement}
                  {doc.stage === 'approved' &&
                    !doc.releaseCleared &&
                    ' · On hold'}
                </small>
                {doc.text || doc.title}
                {filter === 'questions' && doc.note && (
                  <small>{doc.note}</small>
                )}
              </span>
              <ArrowRight size={18} aria-hidden="true" />
            </a>
          ))}
        </section>
        <div className="cm-tools">
          {result.hasPrevPage && (
            <a href={link + '&p=' + result.prevPage}>Previous</a>
          )}
          Page {result.page} of {result.totalPages}
          {result.hasNextPage && (
            <a href={link + '&p=' + result.nextPage}>Next</a>
          )}
        </div>
      </main>
    );
  }
  const tracks = [
    ['Certifications', 'certifications', 'Certifications'],
    ['Questions', 'questions', 'Questions'],
    ['Materials', 'study-materials', 'Study materials'],
    ['Pages', 'landing-pages', 'Landing pages'],
  ] as const;
  const totals = await Promise.all(tracks.map(([, s]) => count(s)));
  const recent = await payload.find({
    ...base,
    collection: 'study-materials',
    limit: 3,
    sort: '-updatedAt',
  });
  const edit = ['admin', 'author'].includes(user.role);
  return (
    <main className="cm">
      <div className="cm-head">
        <div>
          <h1>Dashboard</h1>
        </div>
        <div className="cm-tools">
          {edit && (
            <a className="cm-btn" href={url('study-materials') + '/create'}>
              <Plus size={17} aria-hidden="true" /> New material
            </a>
          )}
          {edit && (
            <a className="cm-btn primary" href={url('questions') + '/create'}>
              <Plus size={17} aria-hidden="true" /> New question
            </a>
          )}
        </div>
      </div>
      {solo && (
        <p className="cm-warning">
          Solo approval enabled until {new Date(solo.expiresAt).toISOString()}
        </p>
      )}
      <div className="cm-stats">
        {tracks.map(([name, s, label], i) => (
          <a key={s} className="cm-panel" href={url(s)}>
            <Icon name={name} />
            <strong>{totals[i]}</strong>
            <span>{label}</span>
          </a>
        ))}
      </div>
      <div className="cm-layout">
        <section className="cm-panel">
          <h2>Review queue</h2>
          {[
            [
              flagged,
              'Mapping issues',
              'Check task and domain matches',
              'mapping',
            ],
            [inReview, 'Questions', 'Review or publish questions', 'questions'],
            [
              materialReview,
              'Study materials',
              'Review or publish resources',
              'materials',
            ],
          ].map(([n, label, detail, f]) => (
            <a key={f} className="cm-item" href={'/admin?queue=1&filter=' + f}>
              <strong>{n}</strong>
              <span>
                {label}
                <small>{detail}</small>
              </span>
              <ArrowRight size={18} aria-hidden="true" />
            </a>
          ))}
        </section>
        <section className="cm-panel">
          <h2>Recent materials</h2>
          {recent.docs.map((d) => (
            <a
              className="cm-item"
              key={d.id}
              href={url('study-materials') + '/' + d.id}
            >
              <Icon name="Materials" />
              <span>
                {d.title}
                <small>
                  {d.kind} · {d.stage || d.visibility}
                </small>
              </span>
            </a>
          ))}
        </section>
      </div>
    </main>
  );
}
