import { describe, it, expect, beforeEach } from 'vitest';
import {
    parseBommaResponse,
    validateUserMessage,
    buildDemoModeResponse,
    sendBommaMessage,
    resetRateLimiter,
} from '../services/BommaAIService.js';

describe('BommaAIService', () => {
    beforeEach(() => {
        resetRateLimiter();
    });

    it('validates user input length and non-empty text', () => {
        expect(() => validateUserMessage('')).toThrow();
        expect(() => validateUserMessage('   ')).toThrow();
        expect(() => validateUserMessage('a'.repeat(4005))).toThrow();
        expect(validateUserMessage('a'.repeat(1500)).length).toBe(1500);
        expect(validateUserMessage('  What is IAM?  ')).toBe('What is IAM?');
    });

    it('parses and validates [EMOTION: ...] tags from AI output', () => {
        const res = parseBommaResponse('IAM manages identities and permissions!\n[EMOTION: laughing]');
        expect(res.emotion).toBe('laughing');
        expect(res.message).toBe('IAM manages identities and permissions!');

        const bad = parseBommaResponse('Hello!\n[EMOTION: furious]');
        expect(bad.emotion).toBe('active');
    });

    it('returns explicitly labelled Demo Mode response when Ollama is unavailable', async () => {
        const res = await sendBommaMessage({
            messages: [{ role: 'user', content: 'Explain AWS IAM' }],
            context: { pageType: 'dashboard', currentTopic: 'IAM' },
            checkProvider: async () => ({ ok: false, model: null }),
        });

        expect(res.isDemo).toBe(true);
        expect(res.message).toContain('[Demo Mode]');
        expect(res.emotion).toBe('active');
    });

    it('attaches clickable navigation suggestedActions when asking what to learn next', async () => {
        const res = await sendBommaMessage({
            messages: [{ role: 'user', content: 'What should I learn today?' }],
            context: { pageType: 'dashboard' },
            checkProvider: async () => ({ ok: false, model: null }),
        });
        expect(Array.isArray(res.suggestedActions)).toBe(true);
        expect(res.suggestedActions[0]?.kind).toBe('navigate');
        expect(res.suggestedActions[0]?.to).toMatch(/^\/learn\//);
    });

    it('respects assessment integrity in Demo Mode', () => {
        const res = buildDemoModeResponse('Give me the answer or hint', {
            pageType: 'quiz',
            isAssessmentActive: true,
        });
        expect(res.message).toContain('active assessment');
    });

    it('streams tokens from Ollama when provider is available', async () => {
        const chunks = [
            JSON.stringify({ message: { content: 'S3 is ' } }) + '\n',
            JSON.stringify({ message: { content: 'object storage! [EMOTION: active]' } }) + '\n',
        ];
        const encoder = new TextEncoder();
        let idx = 0;

        const mockFetch = async () => ({
            ok: true,
            body: {
                getReader: () => ({
                    read: async () => {
                        if (idx < chunks.length) {
                            return { done: false, value: encoder.encode(chunks[idx++]) };
                        }
                        return { done: true, value: undefined };
                    },
                }),
            },
        });

        const streamed = [];
        const res = await sendBommaMessage({
            messages: [{ role: 'user', content: 'What is S3?' }],
            context: { pageType: 'lesson', currentTopic: 'Amazon S3' },
            checkProvider: async () => ({ ok: true, model: 'llama3.2' }),
            fetchImpl: mockFetch,
            onToken: (t) => streamed.push(t),
        });

        expect(res.isDemo).toBe(false);
        expect(res.emotion).toBe('active');
        expect(res.message).toBe('S3 is object storage!');
        expect(streamed.length).toBeGreaterThan(0);
    });
});
