import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import ThemeToggle from '../components/ThemeToggle';
import certifications from '../data/certifications.json';
import bomma from '../features/bomma/assets/active.webp';
import styles from './Landing.module.css';

const choices = [
    ['Amazon S3', 'S3 stores objects in buckets. EC2 runs virtual servers, and RDS manages relational databases.'],
    ['Amazon EC2', 'EC2 provides virtual servers. For files stored as objects in buckets, choose Amazon S3.'],
    ['Amazon RDS', 'RDS manages relational databases. Amazon S3 is the object storage service.'],
];

const steps = [
    ['fa-book-open', 'Follow the curriculum', 'Work through exam domains and open a cheat sheet when you need a refresher.'],
    ['fa-stopwatch', 'Practice under time pressure', 'Take a timed exam or focus on a single topic with flashcards and practice questions.'],
    ['fa-rotate-left', 'Review missed questions', 'Pick up where you left off with progress saved in this browser.'],
];

function Mentor({ title, text }: { title: string; text: string }) {
    return (
        <div className={styles.mentor}>
            <img src={bomma.src} alt="" width="64" height="64" />
            <div aria-live="polite"><strong>{title}</strong><p>{text}</p></div>
        </div>
    );
}

function SampleQuestion() {
    const [selected, setSelected] = useState<number | null>(null);
    return (
        <section className={`panel ${styles.sample}`} aria-labelledby="sample-title">
            <div className={`eyebrow ${styles.row}`}><span>AWS Cloud Practitioner</span><span>Sample question</span></div>
            <h3 id="sample-title">Which AWS service stores files as objects in buckets?</h3>
            {choices.map(([answer], index) => (
                <button key={answer} type="button" aria-pressed={selected === index}
                    className={styles.answer} onClick={() => setSelected(index)}
                    data-result={selected === index ? (index === 0 ? 'correct' : 'wrong') : undefined}>
                    <span>{String.fromCharCode(65 + index)}</span>{answer}
                    {selected === index && <i aria-hidden="true" className={index === 0 ? 'fa-solid fa-circle-check' : 'fa-solid fa-circle-xmark'} />}
                </button>
            ))}
            <Mentor title={selected === null ? 'BOMMA' : selected === 0 ? 'BOMMA · Correct!' : 'BOMMA · Try again'}
                text={selected === null ? 'Choose an answer and I’ll explain how the services differ.' : choices[selected][1]} />
        </section>
    );
}

function LandingHeader() {
    const [open, setOpen] = useState(false);
    return (
        <header className={styles.header}>
            <nav aria-label="Primary" onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}>
                <Link to="/" className={styles.brand} onClick={() => setOpen(false)}>
                    <i className="fa-solid fa-graduation-cap" aria-hidden="true" />Certification Mentor
                </Link>
                <div id="home-menu" className={styles.links} data-open={open}>
                    <NavLink to="/" onClick={() => setOpen(false)}>Home</NavLink>
                    <NavLink to="/certifications" onClick={() => setOpen(false)}>Certifications</NavLink>
                    <a href="#method" onClick={() => setOpen(false)}>How it works</a>
                </div>
                <ThemeToggle />
                <Link className={`btn btn--secondary ${styles.workspace}`} to="/aws/clf-c02">Open AWS workspace</Link>
                <button className={styles.menu} aria-label={open ? 'Close menu' : 'Open menu'}
                    aria-controls="home-menu" aria-expanded={open} onClick={() => setOpen(!open)}>
                    <i className={open ? 'fa-solid fa-xmark' : 'fa-solid fa-bars'} aria-hidden="true" />
                </button>
            </nav>
        </header>
    );
}

export default function Landing({ searchFirst = false }: { searchFirst?: boolean }) {
    const [query, setQuery] = useState('');
    const { hash } = useLocation();
    useEffect(() => {
        if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
        else window.scrollTo(0, 0);
    }, [hash, searchFirst]);

    const terms = query.toLowerCase().trim().split(/\s+/);
    const results = certifications.filter(({ provider, title, code, path }) => {
        const text = [provider, title, code, code.replaceAll('-', ''), path].join(' ').toLowerCase();
        return terms.every(term => text.includes(term));
    });
    const search = (
        <label className={styles.search}>
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
            <input type="search" aria-label="Search certifications" placeholder="Search by name or exam code"
                value={query} onChange={event => setQuery(event.target.value)} />
        </label>
    );

    return (
        <div id="top" className={styles.landing} data-search={searchFirst}>
            <a href="#main-content" className="skip-link">Skip to content</a>
            <LandingHeader />
            <main className={`page ${styles.page}`} id="main-content">
                <div className={styles.hero}>
                    <div className={styles.intro}>
                        {searchFirst ? (
                            <>
                                <h1>Which certification are you studying for?</h1>
                                <p>Find your exam, explore the curriculum, and start practicing.</p>
                                {search}
                            </>
                        ) : (
                            <>
                                <div className="eyebrow">Certification exam prep</div>
                                <h1>Build a study plan around your next exam.</h1>
                                <p>Choose a certification, study one topic at a time, and practice the questions you find hardest.</p>
                                <div className={styles.actions}>
                                    <a href="#catalog" className="btn btn--primary">Browse certifications <i aria-hidden="true" className="fa-solid fa-arrow-down" /></a>
                                    <a href="#method" className="btn btn--secondary">How it works</a>
                                </div>
                            </>
                        )}
                    </div>
                    {!searchFirst && <SampleQuestion />}
                </div>
                <section id="catalog" className={styles.catalog} aria-labelledby="catalog-heading">
                    <div className={styles.heading}>
                        <div>
                            {!searchFirst && <div className="eyebrow">Certification catalog</div>}
                            <h2 id="catalog-heading">{searchFirst ? 'Browse certifications' : 'Choose your next exam'}</h2>
                        </div>
                        {!searchFirst && search}
                    </div>
                    <div className={styles.grid}>
                        {results.map(({ provider, title, code, icon, path }) => (
                            <article key={provider + code} className={`panel ${styles.track}`}>
                                <div className={styles.row}>
                                    <i className={icon} aria-hidden="true" />
                                    <span className={styles.state} data-live={Boolean(path)}>{path ? 'Available' : 'Planned'}</span>
                                </div>
                                <div><small>{provider}</small><h3>{title}</h3></div>
                                <div className={styles.foot}>
                                    <span>{code}</span>
                                    {path && <Link to={path}>Start studying <i className="fa-solid fa-arrow-right" aria-hidden="true" /></Link>}
                                </div>
                            </article>
                        ))}
                    </div>
                    {results.length === 0 && <p role="status">No certifications match. <button className={styles.clear} onClick={() => setQuery('')}>Clear search</button></p>}
                </section>
                {searchFirst && (
                    <div className={`panel ${styles.banner}`}>
                        <Mentor title="Meet BOMMA, your study companion" text="Ask for a simpler explanation or try a short quiz while you study." />
                        <Link className="btn btn--secondary" to="/learn">Explore AWS lessons</Link>
                    </div>
                )}
                <section id="method" className={styles.method}>
                    <h2>How it works</h2>
                    <div className={styles.grid}>
                        {steps.map(([icon, title, text]) => (
                            <div key={title}>
                                <i className={`fa-solid ${icon}`} aria-hidden="true" />
                                <h3>{title}</h3><p>{text}</p>
                            </div>
                        ))}
                    </div>
                </section>
                <footer className={styles.footer}>
                    <span>Certification Mentor · Independent exam preparation</span>
                    <a href="#top">Back to top ↑</a>
                </footer>
            </main>
        </div>
    );
}
