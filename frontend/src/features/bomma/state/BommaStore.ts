import type { BommaPreferences, Message } from '../types';
/**
 * Persistent preferences and session conversation store for Bomma.
 * Isolated per-user in localStorage; tolerates absent/corrupt storage.
 */

const PREFS_KEY = 'bomma_preferences_v1';
const CONVERSATION_KEY = 'bomma_conversation_v1';

export const DEFAULT_PREFERENCES = Object.freeze({
    hidden: false,
    proactiveEnabled: true,
    animationsEnabled: true,
    soundEnabled: false, // Never enable audio automatically
});

function getStorage() {
    if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage;
    }
    return null;
}

export function loadBommaPreferences(storage = getStorage()): BommaPreferences {
    if (!storage) return { ...DEFAULT_PREFERENCES };
    try {
        const raw = storage.getItem(PREFS_KEY);
        if (!raw) return { ...DEFAULT_PREFERENCES };
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_PREFERENCES };
        return {
            hidden: Boolean(parsed.hidden),
            proactiveEnabled: parsed.proactiveEnabled !== false,
            animationsEnabled: parsed.animationsEnabled !== false,
            soundEnabled: Boolean(parsed.soundEnabled),
        };
    } catch {
        return { ...DEFAULT_PREFERENCES };
    }
}

export function saveBommaPreferences(prefs: BommaPreferences, storage = getStorage()) {
    const next = {
        hidden: Boolean(prefs.hidden),
        proactiveEnabled: prefs.proactiveEnabled !== false,
        animationsEnabled: prefs.animationsEnabled !== false,
        soundEnabled: Boolean(prefs.soundEnabled),
    };
    if (storage) {
        try {
            storage.setItem(PREFS_KEY, JSON.stringify(next));
        } catch {
            // Ignore quota errors
        }
    }
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('bomma:preferences', { detail: next }));
    }
    return next;
}

export function loadBommaConversation(storage = getStorage()): Message[] {
    if (!storage) return [];
    try {
        const raw = storage.getItem(CONVERSATION_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed
            .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
            .slice(-30);
    } catch {
        return [];
    }
}

export function saveBommaConversation(messages: Message[], storage = getStorage()) {
    if (!storage) return;
    try {
        const trimmed = (messages || []).slice(-30);
        storage.setItem(CONVERSATION_KEY, JSON.stringify(trimmed));
    } catch {
        // Ignore quota errors
    }
}

export function clearBommaConversation(storage = getStorage()) {
    if (!storage) return;
    try {
        storage.removeItem(CONVERSATION_KEY);
    } catch {
        // Ignore
    }
}
