import { TOTALS } from '../../../lib/curriculum';
import { describe, it, expect } from 'vitest';
import { buildLearningContext, formatContextForPrompt } from '../services/BommaContextService';

function createMemoryStorage(initial: Record<string, string> = {}) {
    const store = { ...initial };
    return {
        getItem: (k: string) => (k in store ? store[k] : null),
        setItem: (k: string, v: string) => { store[k] = String(v); },
        removeItem: (k: string) => { delete store[k]; },
    };
}

describe('BommaContextService', () => {
    it('maps dashboard, curriculum, quiz, flashcards, and cheatsheet routes', () => {
        const storage = createMemoryStorage();
        expect(buildLearningContext('/', { storage }).pageType).toBe('dashboard');
        expect(buildLearningContext('/learn', { storage }).pageType).toBe('curriculum');
        expect(buildLearningContext('/practice-questions', { storage }).pageType).toBe('quiz');
        expect(buildLearningContext('/flashcards', { storage }).pageType).toBe('flashcards');
        expect(buildLearningContext('/cheatsheets/EC2.html', { storage }).pageType).toBe('cheatsheet');
    });

    it('computes real quiz performance from storage without fabricating progress', () => {
        const storage = createMemoryStorage({
            aws_learning_v1: JSON.stringify({
                version: 1,
                topics: {
                    '1:cloud-concepts': {
                        attempts: 4,
                        correctFirstAttempt: 3,
                        answeredIds: ['q1', 'q2', 'q3', 'q4'],
                        retryIds: ['q4'],
                    },
                },
            }),
        });

        const ctx = buildLearningContext('/learn/1/cloud-concepts', { storage });
        expect(ctx.pageType).toBe('lesson');
        expect(ctx.quizPerformance).toEqual({ attempted: 4, correct: 3 });
        expect(ctx.learningProgress).toBe(Math.round((4 / TOTALS.practiceEligible) * 100));
    });

    it('includes assessment integrity instruction when isAssessmentActive is true', () => {
        const ctx = buildLearningContext('/practice-questions', { isAssessmentActive: true });
        const block = formatContextForPrompt(ctx);
        expect(block).toContain('NEVER reveal direct answer letters');
    });

    it('resolves certification-scoped AIF-C01 routes and isolated progress cleanly', () => {
        const storage = createMemoryStorage({
            'certmentor:clf-c02:progress:v1': JSON.stringify({
                version: 1,
                topics: {
                    '1:aws-cloud-concepts': { attempts: 3, correctFirstAttempt: 3, answeredIds: ['q1', 'q2', 'q3'], retryIds: [] },
                },
            }),
        });
        const aifDash = buildLearningContext('/aws/aif-c01', { storage });
        expect(aifDash.certificationId).toBe('aws-aif-c01');
        expect(aifDash.quizPerformance).toEqual({ attempted: 0, correct: 0 });
        expect(buildLearningContext('/aws/aif-c01/learn', { storage }).pageType).toBe('curriculum');
        expect(buildLearningContext('/aws/aif-c01/practice-questions', { storage }).pageType).toBe('quiz');
    });
});
