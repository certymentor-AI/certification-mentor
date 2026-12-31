import type { Domain, Topic } from './lib/curriculum';
import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { Routes, Route, Link, NavLink, useLocation } from 'react-router-dom';
import ThemeToggle from './components/ThemeToggle';
import EconomyBadge from './components/EconomyBadge';
import RewardModal from './components/RewardModal';
import RewardToast from './components/RewardToast';
import { certRoute, listCertifications, resolveCertificationId } from './lib/certifications';
import { getCheatSheets, getDomains, getPracticeQuestions } from './lib/curriculum';
import { getSimulatorQuestions } from './lib/questionEligibility';
import { loadBommaPreferences, saveBommaPreferences } from './features/bomma/state/BommaStore';

const Dashboard = lazy(() => import('./views/Dashboard'));
const PracticeQuestions = lazy(() => import('./views/PracticeQuestions'));
const CheatsheetViewer = lazy(() => import('./views/CheatsheetViewer'));
const Flashcards = lazy(() => import('./views/Flashcards'));
const Learn = lazy(() => import('./views/Learn'));
const TopicLesson = lazy(() => import('./views/TopicLesson'));
const BommaCompanion = lazy(() => import('./features/bomma/components/BommaCompanion'));

interface SearchQuestionItem {
    id: string;
    text: string;
}

function BommaRestoreButton() {
    const [hidden, setHidden] = useState(() => loadBommaPreferences().hidden);

    useEffect(() => {
        const onPref = (e: Event) => {
            if (!(e instanceof CustomEvent)) return;
            if (e?.detail && typeof e.detail.hidden === 'boolean') {
                setHidden(e.detail.hidden);
            }
        };
        window.addEventListener('bomma:preferences', onPref);
        return () => window.removeEventListener('bomma:preferences', onPref);
    }, []);

    if (!hidden) return null;

    return (
        <button
            type="button"
            className="nav__link"
            style={{
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-pill)',
                padding: '4px 10px',
                fontSize: 'var(--fs-xs)',
                cursor: 'pointer',
                background: 'var(--surface-2)',
                whiteSpace: 'nowrap',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
            }}
            onClick={() => {
                const prefs = loadBommaPreferences();
                saveBommaPreferences({ ...prefs, hidden: false });
            }}
            aria-label="Show Bomma companion"
            title="Restore Bomma companion"
        >
            <i className="fa-solid fa-paw" aria-hidden="true"></i>
            <span>Bomma</span>
        </button>
    );
}

function Navbar({ onOpenRewards }: { onOpenRewards: () => void }) {
    const [menuOpen, setMenuOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [searchOpen, setSearchOpen] = useState(false);
    const location = useLocation();
    const searchRef = useRef<HTMLDivElement>(null);

    // Close menus on navigation so a tap on a link never leaves the panel
    // open. Done by adjusting state during render (React's recommended
    // pattern for syncing to a changed prop) rather than in an effect, which
    // would schedule a second render.
    const [lastPath, setLastPath] = useState(location.pathname);
    if (lastPath !== location.pathname) {
        setLastPath(location.pathname);
        if (menuOpen) setMenuOpen(false);
        if (searchOpen) setSearchOpen(false);
        if (searchQuery) setSearchQuery('');
    }

    // Close the search dropdown on outside click / Escape.
    useEffect(() => {
        if (!searchOpen) return undefined;
        const onPointer = (event: MouseEvent) => {
            if (searchRef.current && event.target instanceof Node && !searchRef.current.contains(event.target)) {
                setSearchOpen(false);
            }
        };
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setSearchOpen(false);
        };
        document.addEventListener('mousedown', onPointer);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onPointer);
            document.removeEventListener('keydown', onKey);
        };
    }, [searchOpen]);

    const activeCertId = resolveCertificationId(location.pathname);
    const allCerts = listCertifications();
    const activeCert = allCerts.find((c) => c.id === activeCertId) ?? allCerts[0];
    const navItems = [
        { to: certRoute(activeCert.id, ''), label: 'Dashboard', end: true },
        { to: certRoute(activeCert.id, '/learn'), label: 'Curriculum' },
        { to: certRoute(activeCert.id, '/flashcards'), label: 'Flashcards' },
        { to: certRoute(activeCert.id, '/practice-questions'), label: 'Exam Simulator' },
        { to: certRoute(activeCert.id, '#cheatsheets'), label: 'Cheat sheets', anchor: true },
    ];

    const query = searchQuery.trim().toLowerCase();
    const hasQuery = query.length >= 2;
    const activeCheatSheets = getCheatSheets(activeCert.id);
    const verifiedPool = getPracticeQuestions(activeCert.id);
    const searchableQuestions = verifiedPool.length > 0 ? verifiedPool : getSimulatorQuestions(activeCert.id);
    const results: {
        topics: { domain: Domain; topic: Topic }[];
        cheats: typeof activeCheatSheets;
        questions: SearchQuestionItem[];
    } = { topics: [], cheats: [], questions: [] };

    if (hasQuery) {
        for (const domain of getDomains(activeCert.id)) {
            for (const topic of domain.topics) {
                if (
                    topic.name.toLowerCase().includes(query)
                    && (topic.verifiedCount > 0 || (topic.materials?.cheatsheets?.length ?? 0) > 0)
                ) {
                    results.topics.push({ domain, topic });
                }
            }
        }
        results.topics = results.topics.slice(0, 4);
        results.cheats = activeCheatSheets
            .filter((c) => c.title.toLowerCase().includes(query) || c.desc.toLowerCase().includes(query))
            .slice(0, 3);
        results.questions = searchableQuestions
            .filter((ex) => ex.text.toLowerCase().includes(query))
            .slice(0, 4);
    }

    const closeSearch = () => {
        setSearchOpen(false);
        setSearchQuery('');
    };

    const nothingFound = hasQuery
        && results.topics.length === 0
        && results.cheats.length === 0
        && results.questions.length === 0;

    return (
        <nav className="nav" aria-label="Primary">
            <div className="nav__inner">
                <Link to="/" className="nav__brand" aria-label="Certification Mentor home" title="Certification Mentor home">
                    <i className="fa-brands fa-aws" aria-hidden="true"></i>
                    <span className="nav__brand-name">{activeCert.code}</span>
                    <span className="sub">Study Workspace</span>
                </Link>

                <button
                    type="button"
                    className="nav__toggle"
                    aria-expanded={menuOpen}
                    aria-controls="nav-menu"
                    aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                    onClick={() => setMenuOpen((open) => !open)}
                >
                    <span></span><span></span><span></span>
                </button>

                <div className={`nav__content ${menuOpen ? 'is-open' : ''}`} id="nav-menu">
                    <div className="nav__search" ref={searchRef}>
                        <i className="fa-solid fa-search" aria-hidden="true"></i>
                        <input
                            type="search"
                            role="combobox"
                            aria-expanded={searchOpen && hasQuery}
                            aria-controls="nav-search-results"
                            aria-label="Search topics, cheatsheets and questions"
                            placeholder="Search topics, sheets, questions…"
                            value={searchQuery}
                            onChange={(event) => {
                                setSearchQuery(event.target.value);
                                setSearchOpen(true);
                            }}
                            onFocus={() => setSearchOpen(true)}
                        />
                        {searchOpen && hasQuery && (
                            <div
                                id="nav-search-results"
                                className="search-dropdown"
                                role="listbox"
                            >
                                    {results.topics.length > 0 && (
                                        <div className="search-section-title">Curriculum topics</div>
                                    )}
                                    {results.topics.map(({ domain, topic }) => (
                                        <Link
                                            key={`${domain.number}:${topic.slug}`}
                                            to={certRoute(activeCert.id, `/learn/${domain.number}/${topic.slug}`)}
                                            className="search-item"
                                            onClick={closeSearch}
                                        >
                                            <i className="fa-solid fa-graduation-cap" aria-hidden="true"></i>
                                            <span>
                                                {topic.name}
                                                <span style={{ color: 'var(--text-tertiary)' }}>
                                                    {' '}· Domain {domain.number}
                                                </span>
                                            </span>
                                        </Link>
                                    ))}

                                    {results.cheats.length > 0 && (
                                        <div className="search-section-title">Cheat sheets</div>
                                    )}
                                    {results.cheats.map((c) => (
                                        <Link
                                            key={c.id}
                                            to={certRoute(activeCert.id, `/cheatsheets/${c.id}`)}
                                            className="search-item"
                                            onClick={closeSearch}
                                        >
                                            <i className="fa-solid fa-file-lines" aria-hidden="true"></i>
                                            <span>{c.title}</span>
                                        </Link>
                                    ))}

                                    {results.questions.length > 0 && (
                                        <div className="search-section-title">Practice questions</div>
                                    )}
                                    {results.questions.map((q) => (
                                        <Link
                                            key={q.id}
                                            to={`${certRoute(activeCert.id, '/practice-questions')}?mode=standard&q=${q.id}`}
                                            className="search-item"
                                            onClick={closeSearch}
                                        >
                                            <i className="fa-solid fa-list-check" aria-hidden="true"></i>
                                            <span>
                                                <span className="q-id">{q.id}</span>{' '}
                                                {q.text.length > 60 ? `${q.text.slice(0, 60)}…` : q.text}
                                            </span>
                                        </Link>
                                    ))}

                                    {nothingFound && (
                                        <div className="search-item search-item--empty">No results found.</div>
                                    )}
                            </div>
                        )}
                    </div>

                    <div className="nav__links">
                        {navItems.map((item) => (item.anchor ? (
                            <Link
                                key={item.label}
                                to={item.to}
                                className="nav__link"
                            >
                                {item.label}
                            </Link>
                        ) : (
                            <NavLink
                                key={item.to}
                                to={item.to}
                                end={item.end}
                                className={({ isActive }) => `nav__link ${isActive ? 'is-active' : ''}`}
                            >
                                {item.label}
                            </NavLink>
                        )))}
                    </div>

                    <div className="nav__tools">
                        <Link
                            to="/certifications"
                            className="nav__link"
                            style={{ fontSize: 'var(--fs-xs)', whiteSpace: 'nowrap' }}
                            title="Switch certification"
                        >
                            Switch exam
                        </Link>
                        <BommaRestoreButton />
                        <EconomyBadge onClick={onOpenRewards} />
                        <ThemeToggle />
                    </div>
                </div>
            </div>
        </nav>
    );
}

function Footer() {
    const location = useLocation();
    const certId = resolveCertificationId(location.pathname);
    const certCode = certId === 'aif-c01' ? 'AIF-C01' : 'CLF-C02';
    return (
        <footer className="footer">
            <div className="footer__inner">
                <p>&copy; 2026 AWS {certCode} Study Workspace. Not affiliated with Amazon Web Services.</p>
                <div className="footer__links">
                    <Link to={certRoute(certId, '/learn')}>Curriculum</Link>
                    <Link to={certRoute(certId, '/flashcards')}>Flashcards</Link>
                </div>
            </div>
        </footer>
    );
}

function PageFallback() {
    return (
        <div className="page" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
            <div style={{ textAlign: 'center', color: 'var(--text-tertiary)' }}>
                <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: '2rem', marginBottom: '1rem' }} aria-hidden="true"></i>
                <p>Loading...</p>
            </div>
        </div>
    );
}

function App() {
    const [isRewardOpen, setIsRewardOpen] = useState(false);

    return (
        <>
            <a href="#main-content" className="skip-link">Skip to content</a>
            <Navbar onOpenRewards={() => setIsRewardOpen(true)} />
            <main id="main-content" style={{ flex: 1 }}>
                <Suspense fallback={<PageFallback />}>
                    <Routes>
                        <Route path="/aws/clf-c02" element={<Dashboard />} />
                        <Route path="/aws/:certSlug" element={<Dashboard />} />
                        <Route path="/aws/:certSlug/learn" element={<Learn />} />
                        <Route path="/aws/:certSlug/learn/:domain/:topic" element={<TopicLesson />} />
                        <Route path="/aws/:certSlug/practice-questions" element={<PracticeQuestions />} />
                        <Route path="/aws/:certSlug/flashcards" element={<Flashcards />} />
                        <Route path="/aws/:certSlug/cheatsheets/:id" element={<CheatsheetViewer />} />
                        <Route path="/learn" element={<Learn />} />
                        <Route path="/learn/:domain/:topic" element={<TopicLesson />} />
                        <Route path="/practice-questions" element={<PracticeQuestions />} />
                        <Route path="/flashcards" element={<Flashcards />} />
                        <Route path="/cheatsheets/:id" element={<CheatsheetViewer />} />
                    </Routes>
                </Suspense>
            </main>
            <Footer />
            <Suspense fallback={null}>
                <BommaCompanion />
            </Suspense>
            <RewardToast />
            <RewardModal isOpen={isRewardOpen} onClose={() => setIsRewardOpen(false)} />
        </>
    );
}

export default App;
