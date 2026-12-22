import type { BommaEmotion, BommaActivity, EventPayload, Clock, Timer } from '../types';
interface EmotionState { emotion: BommaEmotion; activity: BommaActivity; priority: number; lastEvent: string; updatedAt: number }
type Listener = (state: EmotionState) => void;
import { EMOTION_CONFIG } from '../config/emotions';
import {
    validateEmotion,
    validateActivity,
    canTransitionEmotion,
    resolveEventSpec,
} from './TransitionRules';

/**
 * Deterministic, authoritative Emotion & Activity Engine for Project BOMMA.
 *
 * Keeps emotional expression (BommaEmotion) separate from operational activity (BommaActivity).
 * Handles priorities, durations, cooldowns, automatic return to neutral, and timer cleanup.
 */
export class EmotionEngine {
    private _now;
    private _setTimer;
    private _clearTimer;
    private _state: EmotionState;
    private _lastTransitionAt;
    private _lastTriggeredByEmotion: Record<string, number>;
    private _returnTimerId: Timer | null;
    private _listeners: Set<Listener>;
    private _disposed;

    constructor(options: Clock = {}) {
        this._now = options.now || (() => Date.now());
        this._setTimer = options.setTimer || ((fn: () => void, ms: number) => setTimeout(fn, ms));
        this._clearTimer = options.clearTimer || ((id: Timer) => clearTimeout(id));

        this._state = {
            emotion: 'neutral',
            activity: 'idle',
            priority: EMOTION_CONFIG.neutral.priority,
            lastEvent: 'app.initialized',
            updatedAt: this._now(),
        };

        this._lastTransitionAt = 0;
        this._lastTriggeredByEmotion = {};
        this._returnTimerId = null;
        this._listeners = new Set();
        this._disposed = false;
    }

    /** Current immutable snapshot */
    getState() {
        return { ...this._state };
    }

    /** Subscribe to state changes. Returns an unsubscribe function. */
    subscribe(listener: Listener) {
        this._listeners.add(listener);
        return () => {
            this._listeners.delete(listener);
        };
    }

    _emit() {
        const snapshot = this.getState();
        for (const listener of this._listeners) {
            try {
                listener(snapshot);
            } catch {
                // Isolate subscriber errors
            }
        }
    }

    _clearReturnTimer() {
        if (this._returnTimerId !== null) {
            this._clearTimer(this._returnTimerId);
            this._returnTimerId = null;
        }
    }

    _scheduleReturnToNeutral(emotion: BommaEmotion) {
        this._clearReturnTimer();
        const cfg = EMOTION_CONFIG[emotion];
        if (!cfg || !cfg.durationMs || cfg.durationMs <= 0) return;

        this._returnTimerId = this._setTimer(() => {
            if (this._disposed) return;
            this._returnTimerId = null;
            // Only settle back to neutral if not actively thinking/celebrating
            const nextActivity = this._state.activity === 'thinking' ? 'thinking' : 'idle';
            this.transition({
                emotion: 'neutral',
                activity: nextActivity,
                priority: EMOTION_CONFIG.neutral.priority,
                eventName: 'bomma.auto_settle',
                force: true,
            });
        }, cfg.durationMs);
    }

    /**
     * Dispatch a named application/learning event to the engine.
     *
     * @param {string} eventName
     * @param {{ emotionOverride?: string, activityOverride?: string, force?: boolean }} [payload]
     * @returns {boolean} whether the transition was applied
     */
    handleEvent(eventName: string, payload: EventPayload = {}) {
        if (this._disposed) return false;

        const spec = resolveEventSpec(eventName);
        if (!spec && !payload.emotionOverride && !payload.activityOverride) {
            return false;
        }

        const nextEmotion = payload.emotionOverride
            ? validateEmotion(payload.emotionOverride)
            : (spec?.emotion || this._state.emotion);
        const nextActivity = payload.activityOverride
            ? validateActivity(payload.activityOverride)
            : (spec?.activity || this._state.activity);
        const nextPriority = spec?.priority ?? EMOTION_CONFIG[validateEmotion(nextEmotion)]?.priority ?? 2;

        return this.transition({
            emotion: nextEmotion,
            activity: nextActivity,
            priority: nextPriority,
            eventName,
            force: Boolean(payload.force),
        });
    }

    /**
     * Apply an AI-suggested emotion, validated against the supported enum
     * and subject to authoritative engine rules.
     *
     * @param {unknown} suggestedEmotion
     * @param {string} [activity]
     */
    applyAISuggestion(suggestedEmotion: unknown, activity = 'responding') {
        const validated = validateEmotion(suggestedEmotion);
        // Never allow AI to put Bomma to sleep directly
        const safeEmotion = validated === 'sleepy' ? 'neutral' : validated;
        return this.transition({
            emotion: safeEmotion,
            activity: validateActivity(activity),
            priority: EMOTION_CONFIG[safeEmotion]?.priority ?? 2,
            eventName: 'bomma.ai.suggestion',
        });
    }

    /**
     * Transition to a target emotion and/or activity.
     *
     * @param {object} params
     * @param {string} params.emotion
     * @param {string} [params.activity]
     * @param {number} [params.priority]
     * @param {string} [params.eventName]
     * @param {boolean} [params.force]
     * @returns {boolean}
     */
    transition({
        emotion,
        activity,
        priority,
        eventName = 'manual',
        force = false,
    }: { emotion: string; activity?: string; priority?: number; eventName?: string; force?: boolean }) {
        if (this._disposed) return false;

        const now = this._now();
        const validEmotion = validateEmotion(emotion);
        const validActivity = activity ? validateActivity(activity) : this._state.activity;
        const nextPriority = typeof priority === 'number'
            ? priority
            : (EMOTION_CONFIG[validEmotion]?.priority ?? 1);

        const check = canTransitionEmotion({
            currentEmotion: this._state.emotion,
            currentPriority: this._state.priority,
            lastTransitionAt: this._lastTransitionAt,
            lastTriggeredByEmotion: this._lastTriggeredByEmotion,
            nextEmotion: validEmotion,
            nextPriority,
            now,
            force,
        });

        // If emotion transition is blocked, only allow operational activity update when staying on the same emotion
        if (!check.allowed) {
            if (validEmotion === this._state.emotion && validActivity !== this._state.activity) {
                this._state = {
                    ...this._state,
                    activity: validActivity,
                    lastEvent: eventName,
                    updatedAt: now,
                };
                this._emit();
                return true;
            }
            return false;
        }

        const changed = validEmotion !== this._state.emotion
            || validActivity !== this._state.activity
            || nextPriority !== this._state.priority;

        this._state = {
            emotion: validEmotion,
            activity: validActivity,
            priority: nextPriority,
            lastEvent: eventName,
            updatedAt: now,
        };

        this._lastTransitionAt = now;
        if (validEmotion !== 'neutral') {
            this._lastTriggeredByEmotion[validEmotion] = now;
        }

        this._scheduleReturnToNeutral(validEmotion);

        if (changed) {
            this._emit();
        }
        return true;
    }

    /** Re-activate engine (e.g. on React StrictMode remount). */
    activate() {
        this._disposed = false;
    }

    /** Clean up all timers and listeners. */
    dispose() {
        this._disposed = true;
        this._clearReturnTimer();
        this._listeners.clear();
    }
}
