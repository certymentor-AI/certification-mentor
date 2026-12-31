import { expect, it, vi } from 'vitest';
import { getDomains, getTotals } from '../curriculum';
import { getAnyQuestionById, getCurriculumQuestions, getSimulatorQuestions } from '../questionEligibility';

vi.mock('../../data/aws/aif-c01/published.json', async () => {
    const { default: outline } = await import('../../data/aws/aif-c01/learning-manifest.json');
    const topic = outline.taxonomy.domains[0].topics[0];
    return { default: [{
        id: 'q8000000001', domain: 1, topic: topic.name, text: 'Which approach uses labeled training examples?',
        options: [{ id: 'A', text: 'Supervised learning' }, { id: 'B', text: 'Clustering' },
            { id: 'C', text: 'Dimensionality reduction' }, { id: 'D', text: 'Association rules' }],
        answer: ['A'], explanation: { whyCorrect: 'Training examples include a target.' },
    }] };
});

it('uses only the live CMS record for AI lessons, flashcards and the simulator', () => {
    expect(getTotals('aif-c01').practiceEligible).toBe(1);
    expect(getDomains('aif-c01')[0].topics[0].questionIds).toEqual(['q8000000001']);
    expect(getCurriculumQuestions('aif-c01').map(q => q.id)).toEqual(['q8000000001']);
    expect(getSimulatorQuestions('aif-c01').map(q => q.id)).toEqual(['q8000000001']);
    expect(getAnyQuestionById('q1', 'aif-c01')).toBeNull();
});
