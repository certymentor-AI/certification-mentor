import { useState, useEffect } from 'react';
import { EmotionEngine } from '../engine/EmotionEngine';

/**
 * Subscribe a React component to an EmotionEngine instance.
 *
 * @param {EmotionEngine} [externalEngine]
 */
export function useBommaEmotion(externalEngine?: EmotionEngine) {
    const [ownEngine] = useState(() => (externalEngine ? null : new EmotionEngine()));
    const engine = externalEngine || ownEngine!;

    const [state, setState] = useState(() => engine.getState());

    useEffect(() => {
        const unsubscribe = engine.subscribe(setState);
        return () => {
            unsubscribe();
            if (!externalEngine && ownEngine) {
                ownEngine.dispose();
            }
        };
    }, [engine, externalEngine, ownEngine]);

    return {
        emotion: state.emotion,
        activity: state.activity,
        lastEvent: state.lastEvent,
        engine,
    };
}
