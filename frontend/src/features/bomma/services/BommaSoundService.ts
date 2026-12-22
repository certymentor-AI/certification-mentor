/**
 * Lightweight Web Audio synthesizer for Bomma companion sound effects.
 * Never plays automatically; only active when user explicitly enables soundEnabled.
 */

let sharedCtx: AudioContext | null = null;

function getAudioContext() {
    if (typeof window === 'undefined') return null;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!sharedCtx) {
        sharedCtx = new Ctx();
    }
    if (sharedCtx.state === 'suspended') {
        sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
}

function playTone(ctx: AudioContext, freq: number, startOffset: number, duration: number, peakGain = 0.045, type: OscillatorType = 'sine') {
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.01);
}

/**
 * Play a gentle Bomma character sound if `enabled` is true.
 * @param {'open' | 'celebrate' | 'respond' | 'confused' | 'toggle'} kind
 * @param {boolean} enabled
 */
export function playBommaSound(kind: string, enabled: boolean) {
    if (!enabled) return;
    try {
        const ctx = getAudioContext();
        if (!ctx) return;

        switch (kind) {
            case 'celebrate':
                // Cheerful 3-note chime (C5 -> E5 -> G5)
                playTone(ctx, 523.25, 0, 0.12, 0.045, 'triangle');
                playTone(ctx, 659.25, 0.08, 0.12, 0.045, 'triangle');
                playTone(ctx, 783.99, 0.16, 0.2, 0.05, 'triangle');
                break;
            case 'open':
            case 'toggle':
                // Friendly 2-note chirp (E5 -> A5)
                playTone(ctx, 659.25, 0, 0.1, 0.04, 'sine');
                playTone(ctx, 880, 0.07, 0.15, 0.045, 'sine');
                break;
            case 'confused':
                // Curious gentle dip (G4 -> B4)
                playTone(ctx, 392, 0, 0.11, 0.035, 'sine');
                playTone(ctx, 493.88, 0.09, 0.14, 0.035, 'sine');
                break;
            case 'respond':
            default:
                // Soft single pop (F5)
                playTone(ctx, 698.46, 0, 0.12, 0.035, 'sine');
                break;
        }
    } catch {
        // Ignore audio errors in restricted environments
    }
}
