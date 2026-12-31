import { describe, it, expect } from 'vitest';
import { evaluateAnswer, isMultiAnswer, formatAnswer, shuffleQuestionOptions } from '../answers';

describe('answer evaluation', () => {
    it('marks a single correct letter', () => {
        expect(evaluateAnswer({ answer: ['A'] }, ['A'])).toBe(true);
    });

    it('marks a single wrong letter', () => {
        expect(evaluateAnswer({ answer: ['A'] }, ['B'])).toBe(false);
    });

    it('requires every letter of a multi-answer question', () => {
        const question = { answer: ['A', 'E'] };
        expect(evaluateAnswer(question, ['A', 'E'])).toBe(true);
        expect(evaluateAnswer(question, ['E', 'A'])).toBe(true); // order is irrelevant
        expect(evaluateAnswer(question, ['A'])).toBe(false);     // under-select
        expect(evaluateAnswer(question, ['A', 'E', 'C'])).toBe(false); // over-select
        expect(evaluateAnswer(question, ['A', 'C'])).toBe(false); // wrong pairing
    });

    it('treats duplicated selections as incorrect rather than double-counting', () => {
        expect(evaluateAnswer({ answer: ['A'] }, ['A', 'A'])).toBe(false);
    });

    it('never marks an empty selection or an empty answer correct', () => {
        expect(evaluateAnswer({ answer: ['A'] }, [])).toBe(false);
        expect(evaluateAnswer({ answer: [] }, ['A'])).toBe(false);
        expect(evaluateAnswer({}, [])).toBe(false);
    });

    it('tolerates malformed input without throwing', () => {
        expect(evaluateAnswer(null, ['A'])).toBe(false);
        expect(evaluateAnswer({ answer: 'A' }, ['A'])).toBe(false);
        expect(evaluateAnswer({ answer: ['A'] }, null)).toBe(false);
    });

    it('isMultiAnswer reflects the answer array', () => {
        expect(isMultiAnswer({ answer: ['A'] })).toBe(false);
        expect(isMultiAnswer({ answer: ['A', 'C'] })).toBe(true);
        expect(isMultiAnswer({ answer: [] })).toBe(false);
        expect(isMultiAnswer(null)).toBe(false);
    });

    it('formatAnswer renders letters for display', () => {
        expect(formatAnswer(['A'])).toBe('A');
        expect(formatAnswer(['A', 'C'])).toBe('A and C');
        expect(formatAnswer([])).toBe('');
        expect(formatAnswer(undefined)).toBe('');
    });

    it('shuffleQuestionOptions preserves answer key and whyOthersWrong mappings', () => {
        const original = {
            options: [
                { id: 'A', text: 'Amazon Bedrock' },
                { id: 'B', text: 'Amazon Polly' },
                { id: 'C', text: 'Amazon Transcribe' },
                { id: 'D', text: 'Amazon Lex' },
            ],
            answer: ['A', 'D'],
            explanation: {
                summary: 'Test summary',
                whyCorrect: 'Bedrock and Lex match',
                whyOthersWrong: {
                    B: 'Polly is TTS',
                    C: 'Transcribe is STT',
                },
            },
        };

        // Reversing RNG values deterministically reorders options
        const calls = [0.9, 0.4, 0.1];
        let idx = 0;
        const shuffled = shuffleQuestionOptions(original, () => calls[idx++] ?? 0);

        expect(shuffled.options.map((o) => o.id)).toEqual(['A', 'B', 'C', 'D']);
        const textToNewId = new Map(shuffled.options.map((o) => [o.text, o.id]));
        const expectedCorrect = [textToNewId.get('Amazon Bedrock')!, textToNewId.get('Amazon Lex')!].sort();
        expect(shuffled.answer).toEqual(expectedCorrect);
        expect(evaluateAnswer(shuffled, expectedCorrect)).toBe(true);

        const wrongPollyId = textToNewId.get('Amazon Polly')!;
        const wrongTranscribeId = textToNewId.get('Amazon Transcribe')!;
        const whyWrong = (shuffled.explanation as { whyOthersWrong: Record<string, string> }).whyOthersWrong;
        expect(whyWrong[wrongPollyId]).toBe('Polly is TTS');
        expect(whyWrong[wrongTranscribeId]).toBe('Transcribe is STT');
        expect(Object.keys(whyWrong).sort()).toEqual([wrongPollyId, wrongTranscribeId].sort());
    });
});
