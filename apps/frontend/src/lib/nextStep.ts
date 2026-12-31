import type { Progress, ProgressStorage } from './progress';
import { DEFAULT_CERTIFICATION_ID } from './certifications';
import { getDomains } from './curriculum';
import { loadProgress } from './progress';

/**
 * "What should I study next" — decided from facts only, scoped per certification.
 */

/** Per-topic real numbers for a domain topic, or zeros if never practised. */
export function topicProgress(progress: Progress | null, domainNumber: string | number, topicSlug: string) {
    const topic = progress?.topics?.[`${domainNumber}:${topicSlug}`];
    if (!topic) {
        return { attempted: 0, correctFirstAttempt: 0, retryCount: 0, hasProgress: false };
    }
    return {
        attempted: topic.answeredIds.length,
        correctFirstAttempt: topic.correctFirstAttempt,
        retryCount: topic.retryIds.length,
        hasProgress: topic.attempts > 0,
    };
}

/**
 * Per-domain totals across a certification manifest's topics.
 */
export function domainProgress(progress: Progress, certId: string = DEFAULT_CERTIFICATION_ID) {
    return getDomains(certId).map((domain) => {
        let attempted = 0;
        let retryCount = 0;
        let practisedTopics = 0;

        for (const topic of domain.topics) {
            const stats = topicProgress(progress, domain.number, topic.slug);
            attempted += stats.attempted;
            retryCount += stats.retryCount;
            if (stats.hasProgress) practisedTopics += 1;
        }

        const verified = domain.topics.reduce((total, topic) => total + topic.verifiedCount, 0);

        return {
            number: domain.number,
            label: domain.label,
            name: domain.name,
            weightPercent: domain.weightPercent,
            verified,
            attempted,
            retryCount,
            practisedTopics,
            topicCount: domain.topics.length,
        };
    });
}

/**
 * The single next action to take for a certification, or null when no verified
 * topic remains unpractised and no retries are owed.
 */
export function suggestNextStep(storage?: ProgressStorage | null, certId: string = DEFAULT_CERTIFICATION_ID) {
    const progress = loadProgress(storage, certId);
    const domains = getDomains(certId);

    // 1. Topics owing a retry — pick the one with the most outstanding.
    let retryChoice = null;
    for (const domain of domains) {
        for (const topic of domain.topics) {
            const stats = topicProgress(progress, domain.number, topic.slug);
            if (stats.retryCount > 0
                && (!retryChoice || stats.retryCount > retryChoice.retryCount)) {
                retryChoice = { domain, topic, retryCount: stats.retryCount };
            }
        }
    }
    if (retryChoice) {
        return {
            kind: 'retry' as const,
            domain: retryChoice.domain,
            topic: retryChoice.topic,
            pending: retryChoice.retryCount,
        };
    }

    // 2. A topic partially practised — resume it before starting something new.
    for (const domain of domains) {
        for (const topic of domain.topics) {
            if (topic.verifiedCount === 0) continue;
            const stats = topicProgress(progress, domain.number, topic.slug);
            if (stats.hasProgress && stats.attempted < topic.verifiedCount) {
                return {
                    kind: 'resume' as const,
                    domain,
                    topic,
                    pending: topic.verifiedCount - stats.attempted,
                };
            }
        }
    }

    // 3. The first unpractised topic that has verified content.
    for (const domain of domains) {
        for (const topic of domain.topics) {
            if (topic.verifiedCount === 0) continue;
            const stats = topicProgress(progress, domain.number, topic.slug);
            if (!stats.hasProgress) {
                return { kind: 'start' as const, domain, topic, pending: topic.verifiedCount };
            }
        }
    }

    // 4. Nothing outstanding.
    return null;
}
