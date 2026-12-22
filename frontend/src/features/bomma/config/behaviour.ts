/**
 * Behaviour & timing configuration for Bomma.
 */

export const BEHAVIOUR_CONFIG = Object.freeze({
    /** Inactivity duration before Bomma becomes sleepy (90 seconds) */
    inactivityThresholdMs: 90 * 1000,

    /** Minimum cooldown between proactive speech bubbles (45 seconds) */
    proactiveCooldownMs: 45 * 1000,

    /** Maximum proactive bubbles per 10-minute window */
    proactiveMaxPerWindow: 4,
    proactiveWindowMs: 10 * 60 * 1000,

    /** How long a proactive speech bubble stays visible (ms) */
    speechBubbleDurationMs: 7500,

    /** Minimum time between AI requests (rate limit guard, ms) */
    minAiRequestIntervalMs: 800,
});
