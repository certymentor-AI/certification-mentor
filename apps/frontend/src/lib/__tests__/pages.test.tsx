import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import Learn from '../../views/Learn';
import TopicLesson from '../../views/TopicLesson';
import Landing from '../../views/Landing';
import Dashboard from '../../views/Dashboard';
import PracticeQuestions from '../../views/PracticeQuestions';
import Flashcards from '../../views/Flashcards';
import { getDomains } from '../curriculum';

// Exercise the pre-publication UI independently of future CMS exports.
vi.mock('../../data/aws/aif-c01/published.json', () => ({ default: [] }));

function renderAt(path: string) {
    return renderToStaticMarkup(
        <MemoryRouter initialEntries={[path]}>
            <Routes>
                <Route path="/" element={<Landing />} />
                <Route path="/certifications" element={<Landing searchFirst />} />
                <Route path="/aws/clf-c02" element={<Dashboard />} />
                <Route path="/aws/:certSlug" element={<Dashboard />} />
                <Route path="/aws/:certSlug/learn" element={<Learn />} />
                <Route path="/aws/:certSlug/learn/:domain/:topic" element={<TopicLesson />} />
                <Route path="/aws/:certSlug/practice-questions" element={<PracticeQuestions />} />
                <Route path="/aws/:certSlug/flashcards" element={<Flashcards />} />
                <Route path="/learn" element={<Learn />} />
                <Route path="/learn/:domain/:topic" element={<TopicLesson />} />
            </Routes>
        </MemoryRouter>,
    );
}

describe('pages render', () => {
    it('offers a sample on the home page and only links to available study tracks', () => {
        const html = renderAt('/');
        expect(html).toContain('Sample question');
        expect(html).toContain('href="/aws/clf-c02"');
        expect(html).toContain('href="/aws/aif-c01"');
        expect(html.match(/Start studying/g)).toHaveLength(2);
        expect(html).toContain('Planned');
    });

    it('opens the catalog with search and no sample question', () => {
        const html = renderAt('/certifications');
        expect(html).toContain('Search certifications');
        expect(html).toContain('Azure Fundamentals');
        expect(html).not.toContain('Sample question');
    });

    it('curriculum view renders all four official domains with weights', () => {
        const html = renderAt('/learn');
        for (const domain of getDomains()) {
            expect(html).toContain(domain.label);
            expect(html).toContain(`${domain.weightPercent}% of scored content`);
        }
        // Verified and not-yet-verified counts are shown separately.
        expect(html).toContain('verified for practice');
        expect(html).toContain('not yet verified');
    });

    it('curriculum links into a topic lesson page', () => {
        const html = renderAt('/learn');
        const domain = getDomains().find((d) => d.topics.length > 0)!;
        const topic = domain.topics.find((t) => t.verifiedCount > 0)!;
        expect(html).toContain(`/learn/${domain.number}/${topic.slug}`);
    });

    it('a topic lesson renders reference material and practice', () => {
        const domain = getDomains().find((d) => d.topics.some((t) => t.verifiedCount > 0))!;
        const topic = domain.topics.find((t) => t.verifiedCount > 0)!;
        const html = renderAt(`/learn/${domain.number}/${topic.slug}`);

        expect(html).toContain(topic.name);
        expect(html).toContain('Reference');
        expect(html).toContain('Practice');
        // Official AWS sources must be linked, not paraphrased.
        for (const url of topic.sourceUrls) {
            expect(html).toContain(url);
        }
    });

    it('an unknown topic shows a not-found message instead of crashing', () => {
        const html = renderAt('/learn/2/no-such-topic');
        expect(html).toContain('Topic not found');
    });

    it('an out-of-range domain does not crash', () => {
        const html = renderAt('/learn/99/anything');
        expect(html).toContain('Topic not found');
    });

    it('dashboard renders the curriculum entry and real totals, not a fake percentage', () => {
        const html = renderAt('/aws/clf-c02');
        expect(html).toContain('Open Curriculum');
        // No invented readiness/progress metric against an arbitrary denominator.
        expect(html).not.toMatch(/\/\s*400\b/);
        expect(html).not.toContain('COMING SOON');
        expect(html).toContain('not yet verified');
    });

    it('renders the AIF-C01 workspace routes through the shared frontend', () => {
        const dash = renderAt('/aws/aif-c01');
        expect(dash).toContain('AIF-C01');
        expect(dash).toContain('Open Curriculum');

        const learn = renderAt('/aws/aif-c01/learn');
        expect(learn).toContain('AIF-C01 curriculum');
        expect(learn).toContain('28% of scored content');
        expect(learn).toContain('not yet verified');

        const domain = getDomains('aif-c01')[0];
        const topic = domain.topics[0];
        const lesson = renderAt(`/aws/aif-c01/learn/${domain.number}/${topic.slug}`);
        expect(lesson).toContain(topic.name.replace(/&/g, '&amp;'));
        expect(lesson).toContain('No verified questions for this topic yet');

        const sim = renderAt('/aws/aif-c01/practice-questions');
        expect(sim).toContain('Practice questions are under review');
        expect(sim).not.toContain('answer-reveal');

        const cards = renderAt('/aws/aif-c01/flashcards');
        expect(cards).toContain('Flashcards are under review');
    });
});
