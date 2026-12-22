/**
 * Emotion definitions, priorities, durations, and cooldowns for Project BOMMA.
 *
 * Higher priority values can interrupt lower priority states.
 * Duration (ms) = how long before automatically returning to neutral (0 = stays until interrupted).
 * Cooldown (ms) = minimum interval before the same non-neutral emotion can re-trigger via low-priority events.
 */

export const EMOTION_CONFIG = Object.freeze({
    neutral: {
        id: 'neutral',
        label: 'Calm & attentive',
        priority: 1,
        durationMs: 0,
        cooldownMs: 0,
    },
    sleepy: {
        id: 'sleepy',
        label: 'Drowsy',
        priority: 0,
        durationMs: 0,
        cooldownMs: 15000,
    },
    confused: {
        id: 'confused',
        label: 'Curious & puzzled',
        priority: 3,
        durationMs: 5500,
        cooldownMs: 4000,
    },
    active: {
        id: 'active',
        label: 'Excited & ready',
        priority: 4,
        durationMs: 6500,
        cooldownMs: 2500,
    },
    laughing: {
        id: 'laughing',
        label: 'Delighted',
        priority: 5,
        durationMs: 5000,
        cooldownMs: 6000,
    },
});

/** Minimum gap (ms) between rapid consecutive emotion transitions unless forced by high priority */
export const MIN_TRANSITION_GAP_MS = 450;

/**
 * Map application/learning events to deterministic emotion + activity responses.
 */
export const EVENT_EMOTION_MAP = Object.freeze({
    'app.initialized': { emotion: 'neutral', activity: 'idle', priority: 1 },
    'bomma.student.greeted': { emotion: 'active', activity: 'responding', priority: 4 },
    'bomma.opened': { emotion: 'active', activity: 'listening', priority: 4 },
    'bomma.closed': { emotion: 'neutral', activity: 'idle', priority: 2 },
    'bomma.clicked': { emotion: 'active', activity: 'listening', priority: 3 },
    'bomma.question.submitted': { emotion: 'active', activity: 'listening', priority: 4 },
    'bomma.ai.processing': { emotion: 'neutral', activity: 'thinking', priority: 4 },
    'bomma.ai.responded': { emotion: 'active', activity: 'responding', priority: 3 },
    'bomma.conversation.humorous': { emotion: 'laughing', activity: 'celebrating', priority: 5 },
    'bomma.question.ambiguous': { emotion: 'confused', activity: 'listening', priority: 4 },
    'bomma.conversation.settled': { emotion: 'neutral', activity: 'idle', priority: 2 },
    'learning.lesson.started': { emotion: 'active', activity: 'idle', priority: 3 },
    'learning.lesson.completed': { emotion: 'active', activity: 'celebrating', priority: 5 },
    'learning.quiz.correct': { emotion: 'laughing', activity: 'celebrating', priority: 5 },
    // Supportive on incorrect: never laugh at the student!
    'learning.quiz.incorrect': { emotion: 'neutral', activity: 'listening', priority: 3 },
    'learning.module.completed': { emotion: 'laughing', activity: 'celebrating', priority: 6 },
    'user.inactive': { emotion: 'sleepy', activity: 'resting', priority: 1 },
    'user.active': { emotion: 'active', activity: 'idle', priority: 4 },
});
