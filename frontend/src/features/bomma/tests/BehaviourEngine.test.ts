import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EmotionEngine } from '../engine/EmotionEngine';
import { BehaviourEngine } from '../engine/BehaviourEngine';
import { BEHAVIOUR_CONFIG } from '../config/behaviour';
import { BOMMA_EVENTS } from '../types/index';

describe('BehaviourEngine', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('transitions to sleepy after inactivity threshold and wakes on activity', () => {
        let now = 10000;
        const emotionEngine = new EmotionEngine({ now: () => now });
        const behaviour = new BehaviourEngine({ emotionEngine, now: () => now });

        expect(emotionEngine.getState().emotion).toBe('neutral');

        vi.advanceTimersByTime(BEHAVIOUR_CONFIG.inactivityThresholdMs + 100);
        expect(emotionEngine.getState().emotion).toBe('sleepy');

        now += BEHAVIOUR_CONFIG.inactivityThresholdMs + 200;
        behaviour.recordUserActivity();
        expect(emotionEngine.getState().emotion).toBe('active');

        behaviour.dispose();
        emotionEngine.dispose();
    });

    it('enforces proactive speech bubble cooldown and disables during active assessments', () => {
        let now = 100000;
        const bubbles: Array<import('../types').Bubble | null> = [];
        const emotionEngine = new EmotionEngine({ now: () => now });
        const behaviour = new BehaviourEngine({
            emotionEngine,
            onSpeechBubble: (b) => bubbles.push(b),
            now: () => now,
        });

        expect(behaviour.showSpeechBubble('First tip!')).toBe(true);
        expect(bubbles[bubbles.length - 1]?.text).toBe('First tip!');

        // Within cooldown -> blocked
        now += 5000;
        expect(behaviour.showSpeechBubble('Too soon!')).toBe(false);

        // After cooldown -> allowed
        now += BEHAVIOUR_CONFIG.proactiveCooldownMs + 1000;
        expect(behaviour.showSpeechBubble('After cooldown!')).toBe(true);

        // During active assessment -> blocked
        now += BEHAVIOUR_CONFIG.proactiveCooldownMs + 1000;
        behaviour.setAssessmentActive(true);
        expect(behaviour.showSpeechBubble('Exam interruption!')).toBe(false);

        behaviour.dispose();
        emotionEngine.dispose();
    });

    it('reacts to learning.lesson.completed with a speech bubble', () => {
        const now = 100000;
        const bubbles: Array<import('../types').Bubble | null> = [];
        const emotionEngine = new EmotionEngine({ now: () => now });
        const behaviour = new BehaviourEngine({
            emotionEngine,
            onSpeechBubble: (b) => bubbles.push(b),
            now: () => now,
        });

        behaviour.handleEvent(BOMMA_EVENTS.LESSON_COMPLETED, { topicName: 'Amazon S3' });
        expect(emotionEngine.getState().emotion).toBe('active');
        expect(bubbles.some((b) => b?.text?.includes('Amazon S3'))).toBe(true);

        behaviour.dispose();
        emotionEngine.dispose();
    });
});
