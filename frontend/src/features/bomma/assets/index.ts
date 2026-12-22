import neutralUrl from './neutral.webp';
import laughingUrl from './laughing.webp';
import confusedUrl from './confused.webp';
import activeUrl from './active.webp';
import sleepyUrl from './sleepy.webp';

/**
 * Canonical Bomma asset map keyed by BommaEmotion.
 */
export const BOMMA_ASSETS = Object.freeze({
    neutral: neutralUrl.src,
    laughing: laughingUrl.src,
    confused: confusedUrl.src,
    active: activeUrl.src,
    sleepy: sleepyUrl.src,
});

/**
 * Resolve asset URL for an emotion with safe fallback to neutral.
 * @param {string} emotion
 * @returns {string}
 */
export function getBommaAssetUrl(emotion: string) {
    return BOMMA_ASSETS[emotion as keyof typeof BOMMA_ASSETS] || BOMMA_ASSETS.neutral;
}

let preloaded = false;

/**
 * Preload all 5 Bomma emotional WebP assets into the browser cache
 * to prevent flickering during emotional transitions.
 */
export function preloadBommaAssets() {
    if (preloaded || typeof window === 'undefined' || typeof Image === 'undefined') {
        return;
    }
    preloaded = true;
    for (const src of Object.values(BOMMA_ASSETS)) {
        const img = new Image();
        img.decoding = 'async';
        img.src = src;
    }
}
