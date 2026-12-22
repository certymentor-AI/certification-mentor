import type { EventPayload } from '../types';
type Handler = (payload: EventPayload, eventName: string) => void;
type GlobalHandler = (eventName: string, payload: EventPayload) => void;
/**
 * Internal application event registry for Project BOMMA.
 *
 * Provides a typed pub/sub bus and bridges DOM CustomEvents (`bomma:event`)
 * so existing pages can emit learning events without tight coupling.
 */

export class EventRegistry {
    private _handlers: Map<string, Set<Handler>>;
    private _globalHandlers: Set<GlobalHandler>;

    constructor() {
        this._handlers = new Map();
        this._globalHandlers = new Set();
    }

    /**
     * Subscribe to a specific event name.
     * @param {string} eventName
     * @param {(payload: EventPayload, eventName: string) => void} handler
     * @returns {() => void} unsubscribe
     */
    on(eventName: string, handler: Handler) {
        if (!this._handlers.has(eventName)) {
            this._handlers.set(eventName, new Set());
        }
        this._handlers.get(eventName)?.add(handler);
        return () => {
            this._handlers.get(eventName)?.delete(handler);
        };
    }

    /**
     * Subscribe to all events.
     * @param {(eventName: string, payload: EventPayload) => void} handler
     * @returns {() => void} unsubscribe
     */
    onAny(handler: GlobalHandler) {
        this._globalHandlers.add(handler);
        return () => {
            this._globalHandlers.delete(handler);
        };
    }

    /**
     * Emit an event synchronously to subscribers.
     * @param {string} eventName
     * @param {any} [payload]
     */
    emit(eventName: string, payload: EventPayload = {}) {
        const set = this._handlers.get(eventName);
        if (set) {
            for (const handler of set) {
                try {
                    handler(payload, eventName);
                } catch {
                    // Isolate handler errors
                }
            }
        }
        for (const handler of this._globalHandlers) {
            try {
                handler(eventName, payload);
            } catch {
                // Isolate handler errors
            }
        }
    }

    clear() {
        this._handlers.clear();
        this._globalHandlers.clear();
    }
}

export const bommaEvents = new EventRegistry();

/**
 * Helper for any page/module in the app to dispatch a Bomma learning event.
 * Works both in browser (via CustomEvent + direct registry) and in Node tests.
 *
 * @param {string} eventName
 * @param {any} [detail]
 */
export function emitBommaEvent(eventName: string, detail: EventPayload = {}) {
    bommaEvents.emit(eventName, detail);
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        try {
            window.dispatchEvent(new CustomEvent('bomma:event', {
                detail: { eventName, payload: detail },
            }));
        } catch {
            // Ignore in restricted environments
        }
    }
}
