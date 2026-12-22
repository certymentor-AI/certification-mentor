import { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { buildLearningContext } from '../services/BommaContextService.js';

/**
 * Track the student's current authorized learning context across route changes
 * and progress/exam updates.
 */
export function useLearningContext(isAssessmentActive = false) {
    const location = useLocation();
    const [revisionTick, setRevisionTick] = useState(0);

    useEffect(() => {
        const refresh = () => setRevisionTick((t) => t + 1);
        window.addEventListener('storage', refresh);
        window.addEventListener('certmentor:economy', refresh);
        return () => {
            window.removeEventListener('storage', refresh);
            window.removeEventListener('certmentor:economy', refresh);
        };
    }, []);

    return useMemo(
        () => buildLearningContext(location.pathname, { isAssessmentActive }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [location.pathname, isAssessmentActive, revisionTick]
    );
}
