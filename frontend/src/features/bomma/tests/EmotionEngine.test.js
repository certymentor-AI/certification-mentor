import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EmotionEngine } from '../engine/EmotionEngine.js';
import { validateEmotion } from '../engine/TransitionRules.js';
import { BOMMA_EVENTS } from '../types/index.js';

describe('EmotionEngine', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('initializes in neutral emotion and idle activity', () => {
        const engine = new EmotionEngine();
        expect(engine.getState().emotion).toBe('neutral');
        expect(engine.getState().activity).toBe('idle');
        engine.dispose();
    });

    it('separates emotion from operational activity during AI processing', () => {
        let now = 10000;
        const engine = new EmotionEngine({ now: () => now });
        engine.handleEvent(BOMMA_EVENTS.OPENED);
        expect(engine.getState().emotion).toBe('active');
        expect(engine.getState().activity).toBe('listening');

        now += 1000;
        engine.handleEvent(BOMMA_EVENTS.AI_PROCESSING);
        expect(engine.getState().emotion).toBe('neutral');
        expect(engine.getState().activity).toBe('thinking');
        engine.dispose();
    });

    it('remains supportive (never laughs) when student answers incorrectly', () => {
        let now = 10000;
        const engine = new EmotionEngine({ now: () => now });
        engine.handleEvent(BOMMA_EVENTS.QUIZ_INCORRECT);
        expect(engine.getState().emotion).toBe('neutral');
        expect(engine.getState().emotion).not.toBe('laughing');
        engine.dispose();
    });

    it('celebrates on correct quiz answer and auto-returns to neutral after duration', () => {
        let now = 10000;
        const engine = new EmotionEngine({ now: () => now });
        engine.handleEvent(BOMMA_EVENTS.QUIZ_CORRECT);
        expect(engine.getState().emotion).toBe('laughing');
        expect(engine.getState().activity).toBe('celebrating');

        vi.advanceTimersByTime(6000);
        expect(engine.getState().emotion).toBe('neutral');
        expect(engine.getState().activity).toBe('idle');
        engine.dispose();
    });

    it('allows higher-priority events to interrupt sleepy state', () => {
        let now = 10000;
        const engine = new EmotionEngine({ now: () => now });
        engine.handleEvent(BOMMA_EVENTS.USER_INACTIVE);
        expect(engine.getState().emotion).toBe('sleepy');

        now += 100;
        engine.handleEvent(BOMMA_EVENTS.USER_ACTIVE);
        expect(engine.getState().emotion).toBe('active');
        engine.dispose();
    });

    it('enforces cooldowns and rapid-transition guard for same/lower priority', () => {
        let now = 10000;
        const engine = new EmotionEngine({ now: () => now });
        expect(engine.handleEvent(BOMMA_EVENTS.QUIZ_CORRECT)).toBe(true);
        expect(engine.getState().emotion).toBe('laughing');

        // Lower-priority event right after cannot override active laughing
        now += 100;
        expect(engine.handleEvent(BOMMA_EVENTS.CLICKED)).toBe(false);
        expect(engine.getState().emotion).toBe('laughing');

        // Settle back to neutral, then try laughing again within 6000ms cooldown
        engine.handleEvent(BOMMA_EVENTS.CONVERSATION_SETTLED);
        now += 1000;
        expect(engine.handleEvent(BOMMA_EVENTS.CONVERSATION_HUMOROUS)).toBe(false);
        engine.dispose();
    });

    it('validates AI-suggested emotions against the supported enum', () => {
        expect(validateEmotion('confused')).toBe('confused');
        expect(validateEmotion('angry')).toBe('neutral');
        expect(validateEmotion(null)).toBe('neutral');

        let now = 10000;
        const engine = new EmotionEngine({ now: () => now });
        engine.applyAISuggestion('invalid_mood');
        expect(engine.getState().emotion).toBe('neutral');

        now += 5000;
        engine.applyAISuggestion('sleepy');
        // AI cannot force sleepy directly
        expect(engine.getState().emotion).toBe('neutral');
        engine.dispose();
    });

    it('cleans up timers on dispose', () => {
        const engine = new EmotionEngine();
        engine.handleEvent(BOMMA_EVENTS.QUIZ_CORRECT);
        engine.dispose();
        vi.advanceTimersByTime(10000);
        // Should remain laughing since return timer was cleared on dispose
        expect(engine.getState().emotion).toBe('laughing');
    });
});
