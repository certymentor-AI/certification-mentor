import { BOMMA_EMOTIONS, BOMMA_ACTIVITIES } from '../types/index.js';
import { EMOTION_CONFIG, EVENT_EMOTION_MAP, MIN_TRANSITION_GAP_MS } from '../config/emotions.js';

/**
 * Validate an emotion value against the supported BommaEmotion enumeration.
 * Returns 'neutral' if invalid or unsupported.
 *
 * @param {unknown} emotion
 * @returns {import('../types/index.js').BommaEmotion}
 */
export function validateEmotion(emotion) {
    if (typeof emotion === 'string' && BOMMA_EMOTIONS.includes(emotion)) {
        return emotion;
    }
    return 'neutral';
}

/**
 * Validate an activity value against the supported BommaActivity enumeration.
 * Returns 'idle' if invalid or unsupported.
 *
 * @param {unknown} activity
 * @returns {import('../types/index.js').BommaActivity}
 */
export function validateActivity(activity) {
    if (typeof activity === 'string' && BOMMA_ACTIVITIES.includes(activity)) {
        return activity;
    }
    return 'idle';
}

/**
 * Determine whether a candidate emotion transition should be accepted given
 * the current state, priority, cooldowns, and rapid-transition guard.
 *
 * @param {object} params
 * @param {string} params.currentEmotion
 * @param {number} params.currentPriority
 * @param {number} params.lastTransitionAt
 * @param {Record<string, number>} params.lastTriggeredByEmotion
 * @param {string} params.nextEmotion
 * @param {number} params.nextPriority
 * @param {number} params.now
 * @param {boolean} [params.force]
 * @returns {{ allowed: boolean, reason?: string }}
 */
export function canTransitionEmotion({
    currentEmotion,
    currentPriority,
    lastTransitionAt,
    lastTriggeredByEmotion,
    nextEmotion,
    nextPriority,
    now,
    force = false,
}) {
    const validNext = validateEmotion(nextEmotion);
    if (validNext !== nextEmotion) {
        return { allowed: false, reason: 'invalid_emotion' };
    }

    if (force) {
        return { allowed: true };
    }

    // Returning to neutral is always allowed when explicitly settling or timing out
    if (validNext === 'neutral') {
        return { allowed: true };
    }

    // Higher-priority events can interrupt lower-priority states (e.g. idle/sleepy)
    const isHigherPriority = nextPriority > currentPriority;

    // Rapid transition guard: prevent flickering on same-or-lower priority bursts
    if (!isHigherPriority && now - lastTransitionAt < MIN_TRANSITION_GAP_MS) {
        return { allowed: false, reason: 'rapid_transition_guard' };
    }

    // Priority check: lower-priority events cannot override an active higher-priority emotion
    if (currentEmotion !== 'neutral' && currentEmotion !== 'sleepy' && nextPriority < currentPriority) {
        return { allowed: false, reason: 'lower_priority' };
    }

    // Cooldown check for non-neutral emotions (only if previously triggered)
    const cfg = EMOTION_CONFIG[validNext];
    const lastForEmotion = lastTriggeredByEmotion[validNext];
    if (lastForEmotion > 0 && cfg && cfg.cooldownMs > 0 && now - lastForEmotion < cfg.cooldownMs) {
        return { allowed: false, reason: 'cooldown_active' };
    }

    return { allowed: true };
}

/**
 * Resolve an event name to its deterministic emotion/activity specification.
 *
 * @param {string} eventName
 * @returns {{ emotion: string, activity: string, priority: number } | null}
 */
export function resolveEventSpec(eventName) {
    return EVENT_EMOTION_MAP[eventName] || null;
}
