/**
 * Internal application event registry for Project BOMMA.
 *
 * Provides a typed pub/sub bus and bridges DOM CustomEvents (`bomma:event`)
 * so existing pages can emit learning events without tight coupling.
 */

export class EventRegistry {
    constructor() {
        this._handlers = new Map();
        this._globalHandlers = new Set();
    }

    /**
     * Subscribe to a specific event name.
     * @param {string} eventName
     * @param {(payload: any, eventName: string) => void} handler
     * @returns {() => void} unsubscribe
     */
    on(eventName, handler) {
        if (!this._handlers.has(eventName)) {
            this._handlers.set(eventName, new Set());
        }
        this._handlers.get(eventName).add(handler);
        return () => {
            this._handlers.get(eventName)?.delete(handler);
        };
    }

    /**
     * Subscribe to all events.
     * @param {(eventName: string, payload: any) => void} handler
     * @returns {() => void} unsubscribe
     */
    onAny(handler) {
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
    emit(eventName, payload = {}) {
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
export function emitBommaEvent(eventName, detail = {}) {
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
