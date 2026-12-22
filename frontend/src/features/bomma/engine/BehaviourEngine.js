import { BEHAVIOUR_CONFIG } from '../config/behaviour.js';
import { BOMMA_EVENTS } from '../types/index.js';

/**
 * BehaviourEngine coordinates:
 * - Inactivity detection -> sleepy transition
 * - Wake-up reaction on user interaction
 * - Proactive speech bubbles with cooldowns, frequency limits, and exam-focus protection
 */
export class BehaviourEngine {
    /**
     * @param {object} options
     * @param {import('./EmotionEngine.js').EmotionEngine} options.emotionEngine
     * @param {(bubble: { text: string, id: number } | null) => void} [options.onSpeechBubble]
     * @param {() => number} [options.now]
     * @param {(fn: Function, ms: number) => any} [options.setTimer]
     * @param {(id: any) => void} [options.clearTimer]
     */
    constructor({
        emotionEngine,
        onSpeechBubble = () => {},
        now = () => Date.now(),
        setTimer = (fn, ms) => setTimeout(fn, ms),
        clearTimer = (id) => clearTimeout(id),
    }) {
        this._emotionEngine = emotionEngine;
        this._onSpeechBubble = onSpeechBubble;
        this._now = now;
        this._setTimer = setTimer;
        this._clearTimer = clearTimer;

        this._inactivityTimerId = null;
        this._bubbleTimerId = null;
        this._isInactive = false;
        this._proactiveTimestamps = [];
        this._lastProactiveAt = 0;
        this._proactiveEnabled = true;
        this._isAssessmentActive = false;
        this._disposed = false;

        this._resetInactivityTimer();
    }

    setProactiveEnabled(enabled) {
        this._proactiveEnabled = Boolean(enabled);
        if (!this._proactiveEnabled) {
            this.dismissSpeechBubble();
        }
    }

    setAssessmentActive(active) {
        this._isAssessmentActive = Boolean(active);
    }

    _clearInactivityTimer() {
        if (this._inactivityTimerId !== null) {
            this._clearTimer(this._inactivityTimerId);
            this._inactivityTimerId = null;
        }
    }

    _resetInactivityTimer() {
        this._clearInactivityTimer();
        if (this._disposed) return;

        this._inactivityTimerId = this._setTimer(() => {
            if (this._disposed) return;
            this._isInactive = true;
            this._emotionEngine.handleEvent(BOMMA_EVENTS.USER_INACTIVE);
        }, BEHAVIOUR_CONFIG.inactivityThresholdMs);
    }

    /**
     * Record user activity. Wakes Bomma up if currently sleepy/inactive.
     */
    recordUserActivity() {
        if (this._disposed) return;
        const wasInactive = this._isInactive || this._emotionEngine.getState().emotion === 'sleepy';
        this._isInactive = false;
        this._resetInactivityTimer();

        if (wasInactive) {
            this._emotionEngine.handleEvent(BOMMA_EVENTS.USER_ACTIVE);
        }
    }

    /**
     * Check whether a proactive speech bubble is allowed right now.
     */
    canShowProactiveBubble() {
        if (this._disposed || !this._proactiveEnabled || this._isAssessmentActive) {
            return false;
        }

        const now = this._now();
        if (now - this._lastProactiveAt < BEHAVIOUR_CONFIG.proactiveCooldownMs) {
            return false;
        }

        const windowStart = now - BEHAVIOUR_CONFIG.proactiveWindowMs;
        this._proactiveTimestamps = this._proactiveTimestamps.filter((ts) => ts >= windowStart);
        if (this._proactiveTimestamps.length >= BEHAVIOUR_CONFIG.proactiveMaxPerWindow) {
            return false;
        }

        return true;
    }

    /**
     * Attempt to show a contextual proactive speech bubble.
     * @param {string} text
     * @param {{ bypassCooldown?: boolean }} [opts]
     * @returns {boolean}
     */
    showSpeechBubble(text, opts = {}) {
        if (this._disposed || !text) return false;
        if (!opts.bypassCooldown && !this.canShowProactiveBubble()) {
            return false;
        }

        const now = this._now();
        if (!opts.bypassCooldown) {
            this._lastProactiveAt = now;
            this._proactiveTimestamps.push(now);
        }

        if (this._bubbleTimerId !== null) {
            this._clearTimer(this._bubbleTimerId);
        }

        this._onSpeechBubble({ text, id: now });
        this._bubbleTimerId = this._setTimer(() => {
            if (this._disposed) return;
            this._bubbleTimerId = null;
            this._onSpeechBubble(null);
        }, BEHAVIOUR_CONFIG.speechBubbleDurationMs);

        return true;
    }

    dismissSpeechBubble() {
        if (this._bubbleTimerId !== null) {
            this._clearTimer(this._bubbleTimerId);
            this._bubbleTimerId = null;
        }
        this._onSpeechBubble(null);
    }

    /**
     * React to a learning or companion event.
     * @param {string} eventName
     * @param {any} [payload]
     */
    handleEvent(eventName, payload = {}) {
        if (this._disposed) return;

        // User-initiated events reset inactivity
        if (eventName !== BOMMA_EVENTS.USER_INACTIVE) {
            this._isInactive = false;
            this._resetInactivityTimer();
        }

        this._emotionEngine.handleEvent(eventName, payload);

        // Proactive speech bubbles for meaningful milestones (respecting cooldowns & exam focus)
        if (eventName === BOMMA_EVENTS.LESSON_COMPLETED) {
            const topic = payload?.topicName ? ` ${payload.topicName}` : ' this lesson';
            this.showSpeechBubble(`Nice work finishing${topic}! Want a quick recap?`);
        } else if (eventName === BOMMA_EVENTS.MODULE_COMPLETED) {
            this.showSpeechBubble('Module conquered! Ready to see what comes next?');
        } else if (eventName === BOMMA_EVENTS.QUIZ_CORRECT && payload?.streak >= 3) {
            this.showSpeechBubble(`${payload.streak} in a row! You are on a roll.`);
        } else if (eventName === BOMMA_EVENTS.QUIZ_INCORRECT) {
            this.showSpeechBubble('Tricky one! Want me to break down why?');
        } else if (eventName === BOMMA_EVENTS.USER_ACTIVE && payload?.wokeUp) {
            this.showSpeechBubble('Welcome back! Ready to pick up where we left off?');
        }
    }

    /** Re-activate behaviour engine (e.g. on React StrictMode remount). */
    start() {
        this._disposed = false;
        this._resetInactivityTimer();
    }

    dispose() {
        this._disposed = true;
        this._clearInactivityTimer();
        if (this._bubbleTimerId !== null) {
            this._clearTimer(this._bubbleTimerId);
            this._bubbleTimerId = null;
        }
    }
}
