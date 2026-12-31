import { useState, useEffect, lazy, Suspense } from 'react';
import { Link, useLocation } from 'react-router-dom';
import MissedByDomain from '../components/MissedByDomain';

const ArchitectureGallery = lazy(() => import('../components/ArchitectureGallery'));
import { certRoute } from '../lib/certifications';
import { domainSummaries, getCheatSheets, getExamGuideUrl, getTotals } from '../lib/curriculum';
import { useCertification } from '../lib/useCertification';
import { overallSummary, clearAllRetries, loadProgress, readExamStats, resetExamStats } from '../lib/progress';
import { getSimulatorQuestions } from '../lib/questionEligibility';
import { suggestNextStep, domainProgress } from '../lib/nextStep';
import { loadEconomy, getReadinessTier } from '../lib/economy';
import './Dashboard.css';

const NEXT_STEP_COPY = {
    retry: {
        eyebrow: 'Pick up where you left off',
        action: 'Clear retries',
        icon: 'fa-solid fa-rotate-right',
    },
    resume: {
        eyebrow: 'Pick up where you left off',
        action: 'Continue topic',
        icon: 'fa-solid fa-play',
    },
    start: {
        eyebrow: 'Start here',
        action: 'Start topic',
        icon: 'fa-solid fa-play',
    },
};

export default function Dashboard() {
    const cert = useCertification();
    return <DashboardContent key={cert.id} cert={cert} />;
}

function DashboardContent({ cert }: { cert: ReturnType<typeof useCertification> }) {
    const [examStats, setExamStats] = useState(() => readExamStats(undefined, cert.id));
    const [economy, setEconomy] = useState(loadEconomy);
    const [, setProgressVersion] = useState(0);
    const [showSyllabus, setShowSyllabus] = useState(false);
    const [isArchitectureOpen, setIsArchitectureOpen] = useState(false);
    const location = useLocation();

    // Re-read both simulator and curriculum progress when storage updates
    useEffect(() => {
        const refresh = () => {
            setExamStats(readExamStats(undefined, cert.id));
            setEconomy(loadEconomy());
            setProgressVersion((v) => v + 1);
        };
        window.addEventListener('storage', refresh);
        window.addEventListener('certmentor:economy', refresh);
        return () => {
            window.removeEventListener('storage', refresh);
            window.removeEventListener('certmentor:economy', refresh);
        };
    }, [cert.id]);

    // Navigating here with a hash (the nav "Cheat sheets" link) scrolls to
    // that section; otherwise land at the top of the workspace.
    useEffect(() => {
        const id = location.hash.replace('#', '');
        if (id) {
            document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
            window.scrollTo({ top: 0 });
        }
    }, [location.hash, cert.id]);

    const totals = getTotals(cert.id);
    const examGuideUrl = getExamGuideUrl(cert.id);
    const cheatSheets = getCheatSheets(cert.id);
    const learning = overallSummary(undefined, cert.id);
    const nextStep = suggestNextStep(undefined, cert.id);
    const domainRows = domainProgress(loadProgress(undefined, cert.id), cert.id);
    const domains = domainSummaries(cert.id);
    const simQuestions = getSimulatorQuestions(cert.id);
    const tier = getReadinessTier(economy.lifetimeEarned);

    const simulatorAccuracy = examStats.totalAppeared > 0
        ? Math.round((examStats.correct / examStats.totalAppeared) * 100)
        : 0;

    const handleResetSimulator = () => {
        if (window.confirm('Reset simulator statistics? Curriculum practice is unaffected.')) {
            const fresh = resetExamStats(undefined, cert.id);
            setExamStats(fresh);
            window.dispatchEvent(new Event('storage'));
        }
    };

    const handleClearAllRetries = () => {
        if (window.confirm('Clear all retry flags across curriculum topics? Your attempt history and first-try scores will remain intact.')) {
            clearAllRetries(undefined, cert.id);
            setProgressVersion((v) => v + 1);
        }
    };

    const copy = nextStep ? NEXT_STEP_COPY[nextStep.kind] : null;

    return (
        <div className="dashboard page">
            {/* ---------------------------------------------------------- Header */}
            <header className="dash-head">
                <p className="eyebrow">{cert.provider === 'Amazon Web Services' ? 'AWS' : cert.provider} Certified {cert.title} · {cert.code}</p>
                <h1>Study workspace</h1>
                <p className="dash-head__lede">
                    {totals.practiceEligible > 0 ? (
                        <>
                            Work through the {domains.length} official exam domains, then practice the{' '}
                            <strong>{totals.practiceEligible}</strong> questions that have been fact-checked
                            against official AWS documentation.
                        </>
                    ) : (
                        <>
                            Work through the {domains.length} official {cert.code} exam domains, study guides,
                            and architecture diagrams, or test yourself with the{' '}
                            <strong>{simQuestions.length}-question</strong> wider practice simulator.
                        </>
                    )}
                </p>

                <div className="dash-head__actions">
                    <Link to={certRoute(cert.id, '/learn')} className="btn btn--primary btn--lg">
                        Open Curriculum <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
                    </Link>
                    <button
                        type="button"
                        className="btn btn--secondary"
                        aria-expanded={showSyllabus}
                        onClick={() => setShowSyllabus((open) => !open)}
                    >
                        <i className="fa-solid fa-list-check" aria-hidden="true"></i>
                        {showSyllabus ? 'Hide syllabus' : 'View syllabus'}
                    </button>
                    {cert.id === 'clf-c02' ? (
                        <a
                            href="/Practice_Questions.pdf"
                            download="AWS_Cloud_Practitioner_Questions.pdf"
                            className="btn btn--ghost"
                        >
                            <i className="fa-solid fa-file-pdf" aria-hidden="true"></i> Download PDF
                        </a>
                    ) : (
                        <Link
                            to={certRoute(cert.id, '/cheatsheets/30_day_study_plan.html')}
                            className="btn btn--ghost"
                        >
                            <i className="fa-solid fa-calendar-check" aria-hidden="true"></i> 30-Day Study Plan
                        </Link>
                    )}
                </div>

                {showSyllabus && (
                    <div className="panel syllabus-panel">
                        <div className="syllabus-panel__head">
                            <h2>Exam breakdown</h2>
                            <p>
                                {cert.examDetails.totalQuestions} questions · {cert.examDetails.durationMinutes} minutes · passing score {cert.examDetails.passingScore}
                            </p>
                        </div>
                        <div className="table-responsive">
                            <table className="syllabus-table">
                                <thead>
                                    <tr>
                                        <th scope="col">Domain</th>
                                        <th scope="col" className="num">Weighting</th>
                                        <th scope="col">Practice content</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {domains.map((domain) => (
                                        <tr key={domain.number}>
                                            <td data-label="Domain">
                                                <span className="domain-tag" data-domain={domain.number}>
                                                    {domain.number}. {domain.name}
                                                </span>
                                            </td>
                                            <td className="num" data-label="Weighting">
                                                <strong>{domain.weightPercent}%</strong>
                                            </td>
                                            <td data-label="Practice content">
                                                <span className="count-verified">
                                                    <i className="fa-solid fa-circle-check" aria-hidden="true"></i>{' '}
                                                    {domain.verified} verified
                                                </span>
                                                <span className="count-unverified">
                                                    <i className="fa-regular fa-circle" aria-hidden="true"></i>{' '}
                                                    {domain.unverified} not yet verified
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <p className="syllabus-panel__foot">
                            <a href={examGuideUrl} target="_blank" rel="noreferrer">
                                AWS {cert.code} exam guide <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i>
                            </a>
                        </p>
                    </div>
                )}
            </header>

            {/* ------------------------------------------------- Next step first */}
            <section className="dash-section" aria-labelledby="next-step-heading">
                <div className="section-head">
                    <div>
                        <p className="eyebrow">Your next step</p>
                        <h2 id="next-step-heading">Decide what to study next</h2>
                    </div>
                </div>

                {nextStep && copy ? (
                    <div className="next-step panel">
                        <div className="next-step__body">
                            <p className="eyebrow">{copy.eyebrow}</p>
                            <h3 className="next-step__title">{nextStep.topic.name}</h3>
                            <p className="next-step__meta">
                                Domain {nextStep.domain.number} · {nextStep.domain.name}
                                {' · '}
                                {nextStep.kind === 'retry'
                                    ? `${nextStep.pending} question${nextStep.pending === 1 ? '' : 's'} still owed a retry`
                                    : `${nextStep.pending} verified question${nextStep.pending === 1 ? '' : 's'} remaining`}
                            </p>
                        </div>
                        <Link
                            to={certRoute(cert.id, `/learn/${nextStep.domain.number}/${nextStep.topic.slug}`)}
                            className="btn btn--primary next-step__cta"
                        >
                            <i className={copy.icon} aria-hidden="true"></i> {copy.action}
                        </Link>
                    </div>
                ) : totals.practiceEligible === 0 ? (
                    <div className="next-step panel">
                        <div className="next-step__body">
                            <p className="eyebrow">Study guides &amp; wider practice ready</p>
                            <h3 className="next-step__title">Explore {cert.code} domains, diagrams &amp; simulator</h3>
                            <p className="next-step__meta">
                                All {totals.totalQuestions} {cert.code} questions are staged as pending independent review. Read domain guides or drill them in the wider-pool simulator.
                            </p>
                        </div>
                        <Link to={certRoute(cert.id, '/learn')} className="btn btn--primary next-step__cta">
                            <i className="fa-solid fa-book-open" aria-hidden="true"></i> Explore curriculum
                        </Link>
                    </div>
                ) : (
                    <div className="next-step next-step--done panel">
                        <div className="next-step__body">
                            <p className="eyebrow">All caught up</p>
                            <h3 className="next-step__title">Every verified question has been attempted</h3>
                            <p className="next-step__meta">
                                Nothing is owed a retry. Reopen any topic to revisit explanations, or
                                start the simulator to work the wider question bank.
                            </p>
                        </div>
                        <Link to={certRoute(cert.id, '/learn')} className="btn btn--secondary next-step__cta">
                            Review curriculum
                        </Link>
                    </div>
                )}
            </section>

            {/* ------------------------------------------- Readiness & CloudCredits */}
            <section className="dash-section" aria-labelledby="readiness-heading">
                <div className="section-head">
                    <div>
                        <p className="eyebrow">Certification Readiness</p>
                        <h2 id="readiness-heading">{tier.badge} {tier.name}</h2>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                        <span className="badge badge--success" style={{ fontSize: '0.85rem' }}>
                            <i className="fa-solid fa-fire" style={{ color: '#ef4444' }}></i> {economy.streak.current}-Day Streak
                        </span>
                        <span className="badge badge--warning" style={{ fontSize: '0.85rem' }}>
                            <i className="fa-solid fa-bolt" style={{ color: '#f59e0b' }}></i> {economy.balance} ⚡ CC Available
                        </span>
                    </div>
                </div>

                <div className="panel" style={{ padding: '1.25rem 1.5rem', background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.05), rgba(59, 130, 246, 0.05))' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                        <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>
                            Tier Progress: <strong>{tier.progressPercent}%</strong>
                        </span>
                        <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                            {tier.creditsNeeded > 0 ? `${tier.creditsNeeded} CC to ${tier.nextTier}` : 'Max Tier Achieved 🏆'}
                        </span>
                    </div>
                    <div className="progress" style={{ height: '10px', background: 'var(--border-subtle)', borderRadius: '6px' }}>
                        <div
                            className="progress__fill"
                            style={{ width: `${tier.progressPercent}%`, backgroundColor: tier.color, borderRadius: '6px' }}
                        ></div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem', flexWrap: 'wrap', gap: '0.75rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        <span>
                            <i className="fa-solid fa-circle-check" style={{ color: '#10b981' }}></i> Answer questions right first time (+10 CC) or clear retries (+5 CC) to advance.
                        </span>
                        <span>
                            AI Deep Tutor Tokens: <strong>{economy.unlockedFeatures.aiDeepTutorQueriesRemaining} remaining</strong>
                        </span>
                    </div>
                </div>
            </section>

            {/* -------------------------------------------------- Real totals */}
            <section className="dash-section" aria-labelledby="progress-heading">
                <div className="section-head">
                    <div>
                        <p className="eyebrow">Recorded practice</p>
                        <h2 id="progress-heading">Your numbers so far</h2>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                        <p className="section-head__note">Counted from answers you actually graded.</p>
                        {learning.retryCount > 0 && (
                            <button
                                type="button"
                                className="btn btn--secondary btn--sm"
                                onClick={handleClearAllRetries}
                                title="Clear owed retries across all topics without losing completions"
                            >
                                <i className="fa-solid fa-rotate-left" aria-hidden="true"></i> Clear all retries ({learning.retryCount})
                            </button>
                        )}
                    </div>
                </div>

                <div className="stat-row dash-stats">
                    <div className="stat">
                        <span className="stat__value">{learning.attempted}</span>
                        <span className="stat__label">Questions attempted</span>
                    </div>
                    <div className="stat stat--success">
                        <span className="stat__value">{learning.correctFirstAttempt}</span>
                        <span className="stat__label">Right first try</span>
                    </div>
                    <div className="stat stat--danger">
                        <span className="stat__value">{learning.retryCount}</span>
                        <span className="stat__label">Owed a retry</span>
                    </div>
                    <div className="stat">
                        <span className="stat__value">{learning.topicsPractised}</span>
                        <span className="stat__label">Topics practised</span>
                    </div>
                </div>

                <p className="dash-note">
                    {learning.attempted === 0
                        ? totals.practiceEligible > 0
                            ? 'No curriculum practice recorded yet. Open a domain below to start — every number on this page is a real question you have answered, and nothing is extrapolated.'
                            : 'No verified curriculum drills are published for this certification yet. Review the domains and study sheets below, or practice with the wider simulator pool.'
                        : `${learning.attempted} of ${totals.practiceEligible} verified questions attempted. These totals come from your own graded answers; nothing is extrapolated.`}
                </p>

                <ul className="domain-list">
                    {domainRows.map((domain) => {
                        const attempted = Math.min(domain.attempted, domain.verified);
                        const percent = domain.verified > 0
                            ? Math.round((attempted / domain.verified) * 100)
                            : 0;

                        return (
                            <li key={domain.number}>
                                <Link to={certRoute(cert.id, '/learn')} className="domain-row">
                                    <div className="domain-row__top">
                                        <span className="domain-row__name">{domain.label}</span>
                                        <span className="domain-row__weight">
                                            {domain.weightPercent}% of scored content
                                        </span>
                                    </div>

                                    <div className="domain-row__progress">
                                        <div className="progress" aria-hidden="true">
                                            <span
                                                className="progress__fill"
                                                style={{ width: `${percent}%` }}
                                            ></span>
                                        </div>
                                        <span className="domain-row__attempted">
                                            {attempted} of {domain.verified} attempted
                                        </span>
                                    </div>

                                    <div className="domain-row__counts">
                                        <span className="count-verified">
                                            <i className="fa-solid fa-circle-check" aria-hidden="true"></i>{' '}
                                            {domain.verified} verified for practice
                                        </span>
                                        <span className="count-unverified">
                                            <i className="fa-regular fa-circle" aria-hidden="true"></i>{' '}
                                            {domains.find((d) => d.number === domain.number)?.unverified ?? 0} not yet verified
                                        </span>
                                        <span className="domain-row__arrow" aria-hidden="true">
                                            <i className="fa-solid fa-arrow-right"></i>
                                        </span>
                                    </div>
                                </Link>
                            </li>
                        );
                    })}
                </ul>
            </section>

            {/* ---------------------------------------------- Reference material */}
            <section id="cheatsheets" className="dash-section" aria-labelledby="sheets-heading">
                <div className="section-head">
                    <div>
                        <p className="eyebrow">Reference</p>
                        <h2 id="sheets-heading">Cheat sheets</h2>
                    </div>
                    <p className="section-head__note">
                        Browse reference guides by exam domain.
                    </p>
                </div>

                <div className="sheet-groups">
                    {domains.map(domain => (
                        <section className="sheet-group" key={domain.number}>
                            <h3>{domain.label}</h3>
                            <ul className="sheet-list">
                                {cheatSheets.filter(sheet => sheet.domain === domain.number).map(sheet => (
                                    <li key={sheet.id}>
                                        <Link to={certRoute(cert.id, `/cheatsheets/${sheet.id}`)} className="sheet-row">
                                            <span className="sheet-row__title">{sheet.title}</span>
                                            <span className="sheet-row__desc">{sheet.desc}</span>
                                            <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    ))}
                </div>
            </section>

            {/* ------------------------------------------------- Simulator (secondary) */}
            <section id="practice-questions" className="dash-section" aria-labelledby="sim-heading">
                <div className="section-head">
                    <div>
                        <p className="eyebrow">Optional · wider practice</p>
                        <h2 id="sim-heading">Exam simulator</h2>
                    </div>
                </div>

                <div className="panel sim-panel">
                    <div className="callout callout--warning">
                        <i className="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
                        <p>
                            The simulator draws on the full{' '}
                            <strong>{simQuestions.length}-question</strong> bank, including questions that have{' '}
                            <strong>not yet been fact-checked</strong>. Curriculum practice above only
                            uses the {totals.practiceEligible} verified questions. Results from the two
                            are stored separately.
                        </p>
                    </div>

                    <div className="stat-row sim-stats">
                        <div className="stat">
                            <span className="stat__value">{examStats.totalAppeared}</span>
                            <span className="stat__label">Attempted</span>
                        </div>
                        <div className="stat stat--success">
                            <span className="stat__value">{examStats.correct}</span>
                            <span className="stat__label">Correct</span>
                        </div>
                        <div className="stat stat--danger">
                            <span className="stat__value">{examStats.incorrectIds.length}</span>
                            <span className="stat__label">Needs review</span>
                        </div>
                        <div className="stat">
                            <span className="stat__value">{simulatorAccuracy}%</span>
                            <span className="stat__label">Accuracy on attempted</span>
                        </div>
                    </div>

                    {examStats.incorrectIds?.length > 0 && (
                        <MissedByDomain incorrectIds={examStats.incorrectIds} certId={cert.id} />
                    )}

                    <div className="sim-actions">
                        <Link to={certRoute(cert.id, '/practice-questions?mode=standard')} className="btn btn--secondary">
                            {examStats.totalAppeared > 0 ? 'Resume simulator' : 'Start simulator'}
                        </Link>
                        <Link to={certRoute(cert.id, '/practice-questions?mode=exam')} className="btn btn--ghost">
                            <i className="fa-solid fa-stopwatch" aria-hidden="true"></i> Time-attack exam
                        </Link>
                        <Link to={certRoute(cert.id, '/practice-questions?mode=weakness')} className="btn btn--ghost">
                            <i className="fa-solid fa-bullseye" aria-hidden="true"></i>{' '}
                            Retry weak areas ({examStats.incorrectIds.length})
                        </Link>
                        {examStats.totalAppeared > 0 && (
                            <button type="button" className="btn btn--danger" onClick={handleResetSimulator}>
                                Reset simulator stats
                            </button>
                        )}
                    </div>
                </div>
            </section>

            {/* -------------------------------------------------------- Diagrams */}
            <section id="interactive-diagram" className="dash-section">
                <button
                    type="button"
                    className="btn btn--secondary diagram-toggle"
                    aria-expanded={isArchitectureOpen}
                    onClick={() => setIsArchitectureOpen((open) => !open)}
                >
                    <i
                        className={`fa-solid ${isArchitectureOpen ? 'fa-chevron-up' : 'fa-sitemap'}`}
                        aria-hidden="true"
                    ></i>
                    Architecture diagrams ({isArchitectureOpen ? 'hide' : 'show'})
                </button>

                {isArchitectureOpen && (
                    <div className="diagram-panel">
                        <Suspense fallback={<div className="panel" style={{ textAlign: 'center', padding: '2rem' }}><i className="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Loading diagrams...</div>}>
                            <ArchitectureGallery certId={cert.id} />
                        </Suspense>
                    </div>
                )}
            </section>
        </div>
    );
}
