export type ProgressStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export interface TopicProgress {
    attempts: number;
    correctFirstAttempt: number;
    answeredIds: string[];
    retryIds: string[];
}
export interface Progress {
    version: number;
    topics: Record<string, TopicProgress>;
}

export interface ExamStats {
    totalAppeared: number;
    correct: number;
    incorrectIds: string[];
}

/**
 * Certification-scoped progress & simulator stats persistence.
 *
 * Keys follow `certmentor:<certificationId>:progress:v1` and
 * `certmentor:<certificationId>:exam_stats:v1` so learner progress never
 * collides across certifications served from the same origin.
 *
 * Legacy Cloud Practitioner (`clf-c02`) records stored under `aws_learning_v1`
 * and `aws_exam_stats` are safely migrated on read when the scoped key is not
 * yet present.
 */

export const STORAGE_KEY = 'aws_learning_v1';
export const LEGACY_EXAM_STATS_KEY = 'aws_exam_stats';
export const PROGRESS_VERSION = 1;
export const DEFAULT_CERT_ID = 'clf-c02';

export function getProgressKey(certificationId = DEFAULT_CERT_ID) {
    return `certmentor:${certificationId}:progress:v1`;
}

export function getExamStatsKey(certificationId = DEFAULT_CERT_ID) {
    return `certmentor:${certificationId}:exam_stats:v1`;
}

const EMPTY_PROGRESS = (): Progress => ({ version: PROGRESS_VERSION, topics: {} });
const EMPTY_EXAM_STATS = (): ExamStats => ({ totalAppeared: 0, correct: 0, incorrectIds: [] });

function defaultStorage() {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
    return null;
}

function emptyTopic(): TopicProgress {
    return { attempts: 0, correctFirstAttempt: 0, answeredIds: [], retryIds: [] };
}

function parseProgressPayload(raw: string | null): Progress | null {
    if (!raw) return null;
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        return null;
    }
    if (!parsed || typeof parsed !== 'object') return null;
    const obj = parsed as { version?: unknown; topics?: unknown };
    if (obj.version !== PROGRESS_VERSION || typeof obj.topics !== 'object' || obj.topics === null) {
        return null;
    }

    const topics: Progress['topics'] = {};
    for (const [key, value] of Object.entries(obj.topics as Record<string, TopicProgress>)) {
        if (!value || typeof value !== 'object') continue;
        topics[key] = {
            attempts: Number.isFinite(value.attempts) ? value.attempts : 0,
            correctFirstAttempt: Number.isFinite(value.correctFirstAttempt) ? value.correctFirstAttempt : 0,
            answeredIds: Array.isArray(value.answeredIds) ? value.answeredIds.filter((id) => typeof id === 'string') : [],
            retryIds: Array.isArray(value.retryIds) ? value.retryIds.filter((id) => typeof id === 'string') : [],
        };
    }
    return { version: PROGRESS_VERSION, topics };
}

/**
 * Read certification-scoped progress, tolerating absent or corrupt data and
 * safely migrating legacy Cloud Practitioner (`clf-c02`) storage.
 */
export function loadProgress(
    storage: ProgressStorage | null = defaultStorage(),
    certificationId = DEFAULT_CERT_ID,
) {
    if (!storage) return EMPTY_PROGRESS();
    const scopedKey = getProgressKey(certificationId);
    const scopedRaw = storage.getItem(scopedKey);
    if (scopedRaw !== null) {
        return parseProgressPayload(scopedRaw) ?? EMPTY_PROGRESS();
    }

    // Safely migrate legacy CLF-C02 progress once into the scoped key.
    if (certificationId === DEFAULT_CERT_ID) {
        const legacyRaw = storage.getItem(STORAGE_KEY);
        const migrated = parseProgressPayload(legacyRaw);
        if (migrated) {
            try {
                storage.setItem(scopedKey, JSON.stringify(migrated));
            } catch {
                // Best-effort migration; still return parsed data in memory.
            }
            return migrated;
        }
    }

    return EMPTY_PROGRESS();
}

export function saveProgress(
    progress: Progress,
    storage: ProgressStorage | null = defaultStorage(),
    certificationId = DEFAULT_CERT_ID,
) {
    if (!storage) return false;
    try {
        storage.setItem(getProgressKey(certificationId), JSON.stringify(progress));
    } catch {
        return false;
    }
    return true;
}

/**
 * Record one graded answer for a certification.
 */
export function recordAnswer(
    location: { domain: string | number; slug: string; questionId: string },
    isCorrect: boolean,
    storage: ProgressStorage | null = defaultStorage(),
    certificationId = DEFAULT_CERT_ID,
) {
    const progress = loadProgress(storage, certificationId);
    const key = `${location.domain}:${location.slug}`;
    const topic = progress.topics[key] ?? emptyTopic();
    const alreadyAnswered = topic.answeredIds.includes(location.questionId);

    topic.attempts += 1;
    if (!alreadyAnswered) {
        topic.answeredIds.push(location.questionId);
        if (isCorrect) topic.correctFirstAttempt += 1;
    }
    if (isCorrect) {
        topic.retryIds = topic.retryIds.filter((id) => id !== location.questionId);
    } else if (!topic.retryIds.includes(location.questionId)) {
        topic.retryIds.push(location.questionId);
    }

    progress.topics[key] = topic;
    saveProgress(progress, storage, certificationId);
    return progress;
}

/** Stats for one topic, with zeros when the topic has never been practised. */
export function topicStats(
    domainNumber: string | number,
    topicSlug: string,
    storage: ProgressStorage | null = defaultStorage(),
    certificationId = DEFAULT_CERT_ID,
) {
    const progress = loadProgress(storage, certificationId);
    return progress.topics[`${domainNumber}:${topicSlug}`] ?? emptyTopic();
}

/** Clear one topic's recorded attempts (the reset control on the lesson page). */
export function resetTopic(
    domainNumber: string | number,
    topicSlug: string,
    storage: ProgressStorage | null = defaultStorage(),
    certificationId = DEFAULT_CERT_ID,
) {
    const progress = loadProgress(storage, certificationId);
    delete progress.topics[`${domainNumber}:${topicSlug}`];
    saveProgress(progress, storage, certificationId);
    return progress;
}

/**
 * Clear only the retry records for a specific topic.
 */
export function clearTopicRetries(
    domainNumber: string | number,
    topicSlug: string,
    storage: ProgressStorage | null = defaultStorage(),
    certificationId = DEFAULT_CERT_ID,
) {
    const progress = loadProgress(storage, certificationId);
    const key = `${domainNumber}:${topicSlug}`;
    if (progress.topics[key]) {
        progress.topics[key].retryIds = [];
        saveProgress(progress, storage, certificationId);
    }
    return progress;
}

/**
 * Clear retry records across all topics for a certification.
 */
export function clearAllRetries(
    storage: ProgressStorage | null = defaultStorage(),
    certificationId = DEFAULT_CERT_ID,
) {
    const progress = loadProgress(storage, certificationId);
    for (const key of Object.keys(progress.topics)) {
        if (progress.topics[key]) {
            progress.topics[key].retryIds = [];
        }
    }
    saveProgress(progress, storage, certificationId);
    return progress;
}

/**
 * Real totals across every practised topic for a certification.
 */
export function overallSummary(
    storage: ProgressStorage | null = defaultStorage(),
    certificationId = DEFAULT_CERT_ID,
) {
    const progress = loadProgress(storage, certificationId);
    const values = Object.values(progress.topics);
    let topicsPractised = 0;
    let attempted = 0;
    let correctFirstAttempt = 0;
    let retryCount = 0;

    for (const topic of values) {
        if (topic.attempts > 0) topicsPractised += 1;
        attempted += topic.answeredIds.length;
        correctFirstAttempt += topic.correctFirstAttempt;
        retryCount += topic.retryIds.length;
    }

    return { topicsPractised, attempted, correctFirstAttempt, retryCount };
}

/** Wipe curriculum progress for a single certification. */
export function resetAllProgress(
    storage: ProgressStorage | null = defaultStorage(),
    certificationId = DEFAULT_CERT_ID,
) {
    if (!storage) return;
    storage.removeItem(getProgressKey(certificationId));
    if (certificationId === DEFAULT_CERT_ID) {
        storage.removeItem(STORAGE_KEY);
    }
}

function parseExamStatsPayload(raw: string | null): ExamStats | null {
    if (!raw) return null;
    try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return null;
        return {
            totalAppeared: Number(parsed.totalAppeared) || 0,
            correct: Number(parsed.correct) || 0,
            incorrectIds: Array.isArray(parsed.incorrectIds)
                ? parsed.incorrectIds.filter((id: unknown): id is string => typeof id === 'string')
                : [],
        };
    } catch {
        return null;
    }
}

/** Read persisted simulator stats per certification, migrating legacy `aws_exam_stats` for CLF-C02. */
export function readExamStats(
    storage: ProgressStorage | null = defaultStorage(),
    certificationId = DEFAULT_CERT_ID,
): ExamStats {
    if (!storage) return EMPTY_EXAM_STATS();
    const scopedKey = getExamStatsKey(certificationId);
    const scopedRaw = storage.getItem(scopedKey);
    if (scopedRaw !== null) {
        return parseExamStatsPayload(scopedRaw) ?? EMPTY_EXAM_STATS();
    }

    if (certificationId === DEFAULT_CERT_ID) {
        const legacyRaw = storage.getItem(LEGACY_EXAM_STATS_KEY);
        const migrated = parseExamStatsPayload(legacyRaw);
        if (migrated) {
            try {
                storage.setItem(scopedKey, JSON.stringify(migrated));
            } catch {
                // Best-effort migration.
            }
            return migrated;
        }
    }

    return EMPTY_EXAM_STATS();
}

export function saveExamStats(
    stats: ExamStats,
    storage: ProgressStorage | null = defaultStorage(),
    certificationId = DEFAULT_CERT_ID,
) {
    if (!storage) return false;
    try {
        storage.setItem(getExamStatsKey(certificationId), JSON.stringify(stats));
    } catch {
        return false;
    }
    return true;
}

export function resetExamStats(
    storage: ProgressStorage | null = defaultStorage(),
    certificationId = DEFAULT_CERT_ID,
) {
    if (!storage) return EMPTY_EXAM_STATS();
    const fresh = EMPTY_EXAM_STATS();
    saveExamStats(fresh, storage, certificationId);
    if (certificationId === DEFAULT_CERT_ID) {
        storage.removeItem(LEGACY_EXAM_STATS_KEY);
    }
    return fresh;
}
