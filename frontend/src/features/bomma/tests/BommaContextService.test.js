import { describe, it, expect } from 'vitest';
import { buildLearningContext, formatContextForPrompt } from '../services/BommaContextService.js';

function createMemoryStorage(initial = {}) {
    const store = { ...initial };
    return {
        getItem: (k) => (k in store ? store[k] : null),
        setItem: (k, v) => { store[k] = String(v); },
        removeItem: (k) => { delete store[k]; },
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
        expect(ctx.learningProgress).toBeGreaterThanOrEqual(0);
    });

    it('includes assessment integrity instruction when isAssessmentActive is true', () => {
        const ctx = buildLearningContext('/practice-questions', { isAssessmentActive: true });
        const block = formatContextForPrompt(ctx);
        expect(block).toContain('NEVER reveal direct answer letters');
    });
});
