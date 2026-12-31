import { Link } from 'react-router-dom';
import { certRoute } from '../lib/certifications';
import { domainSummaries, getExamGuideUrl, getTotals } from '../lib/curriculum';
import { useCertification } from '../lib/useCertification';
import './Learn.css';

/**
 * Curriculum view organised by the active certification's official exam domains.
 *
 * Every number here counts real questions from the learning manifest:
 * "verified" questions have been checked against official AWS documentation,
 * and "not yet verified" are the blocked / needs-review items that practice
 * deliberately excludes. The two are never added together, and no mastery or
 * readiness percentage is shown anywhere on this page.
 */
export default function Learn() {
    const cert = useCertification();
    const domains = domainSummaries(cert.id);
    const totals = getTotals(cert.id);
    const examGuideUrl = getExamGuideUrl(cert.id);
    const excludedTotal = totals.excluded['needs-review']
        + totals.excluded.unsupported
        + totals.excluded.blocked;

    return (
        <div className="learn-page page">
            <header className="learn-header">
                <p className="eyebrow">Study path · {cert.fullName}</p>
                <h1>{cert.code} curriculum</h1>
                <p className="learn-sub">
                    The {domains.length} official exam domains, weighted as in the{' '}
                    <a href={examGuideUrl} target="_blank" rel="noreferrer">
                        AWS {cert.code} exam guide
                    </a>. Pick a topic to read the reference material and practise its
                    verified questions.
                </p>
            </header>

            <div className="verification-note" role="note">
                <i className="fa-solid fa-shield-halved" aria-hidden="true"></i>
                <p>
                    <strong>{totals.practiceEligible}</strong> of {totals.totalQuestions} questions
                    are fact-checked against official AWS documentation and available as practice.{' '}
                    <strong>{excludedTotal}</strong> questions
                    {totals.excluded.blocked > 0 ? ` (${totals.excluded.blocked} with unresolved answers)` : ''} are{' '}
                    <span className="em">not yet verified</span>: they are kept out of curriculum practice and
                    are never presented as verified content.
                </p>
            </div>

            {domains.map((domain) => (
                <section key={domain.number} id={`domain-${domain.number}`} className="domain-block">
                    <div className="domain-head">
                        <h2>{domain.label}</h2>
                        <span className="domain-weight">{domain.weightPercent}% of scored content</span>
                    </div>

                    <div className="domain-counts">
                        <span className="count-verified">
                            <i className="fa-solid fa-circle-check" aria-hidden="true"></i>{' '}
                            {domain.verified} verified for practice
                        </span>
                        <span className="count-unverified">
                            <i className="fa-regular fa-circle" aria-hidden="true"></i>{' '}
                            {domain.unverified} not yet verified
                        </span>
                        <span>{domain.topicCount} topics</span>
                    </div>

                    {domain.taskStatements.length > 0 && (
                        <ul className="task-statements" aria-label={`Task statements for ${domain.name}`}>
                            {domain.taskStatements.map((task) => (
                                <li key={task.id}>
                                    <span className="task-id">{task.id}</span>
                                    <span>{task.statement}</span>
                                </li>
                            ))}
                        </ul>
                    )}

                    <table className="topic-table">
                        <thead>
                            <tr>
                                <th scope="col">Topic</th>
                                <th scope="col" className="num">Verified questions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {domain.topics.map((topic) => {
                                const hasStudyContent = topic.verifiedCount > 0
                                    || (topic.materials?.cheatsheets?.length ?? 0) > 0
                                    || Boolean(topic.materials?.diagram);

                                return (
                                    <tr key={topic.slug}>
                                        <td data-label="Topic">
                                            {hasStudyContent ? (
                                                <Link to={certRoute(cert.id, `/learn/${domain.number}/${topic.slug}`)}>
                                                    <span>{topic.name}</span>
                                                    <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
                                                </Link>
                                            ) : (
                                                <span className="empty-topic">
                                                    <span>{topic.name}</span>
                                                    <span className="empty-note">— no verified questions yet</span>
                                                </span>
                                            )}
                                        </td>
                                        <td className="num" data-label="Verified questions">
                                            {topic.verifiedCount > 0
                                                ? topic.verifiedCount
                                                : `0 verified${topic.unverifiedCount ? ` · ${topic.unverifiedCount} pending` : ''}`}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </section>
            ))}
        </div>
    );
}
