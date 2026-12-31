import {
    type CertificationId,
    type CertificationDomain,
    type DomainTopic,
    type CertificationQuestion,
    type CheatSheetEntry,
    type LearningManifestData,
    DEFAULT_CERTIFICATION_ID,
    getCertificationConfig,
    resolveCertificationId,
} from './certifications';

/**
 * Curriculum helpers built on top of the generated learning manifests.
 *
 * Each manifest is produced by scripts/question-data/build-learning-manifest.mjs
 * from a certification-scoped factual-verification report, and only includes
 * questions whose verification status is "verified". Everything here is pure so
 * it can be unit tested without React or the DOM.
 */

export type Domain = CertificationDomain;
export type Topic = DomainTopic;
export type PracticeQuestion = CertificationQuestion;

interface CertIndex {
    manifest: LearningManifestData;
    cheatSheets: CheatSheetEntry[];
    domainsByNumber: Map<number, Domain>;
    topicsBySlug: Map<string, Topic>;
    questionsById: Map<string, PracticeQuestion>;
}

const indexCache = new Map<CertificationId, CertIndex>();

function getIndex(certId: string | CertificationId = DEFAULT_CERTIFICATION_ID): CertIndex {
    const id = resolveCertificationId(certId);
    const cached = indexCache.get(id);
    if (cached) return cached;

    const config = getCertificationConfig(id);
    const domainsByNumber = new Map(config.manifest.taxonomy.domains.map((domain) => [domain.number, domain]));
    const topicsBySlug = new Map<string, Topic>();
    for (const domain of config.manifest.taxonomy.domains) {
        for (const topic of domain.topics) {
            topicsBySlug.set(topicKey(domain.number, topic.slug), topic);
        }
    }
    const questionsById = new Map(config.manifest.practiceQuestions.map((question) => [question.id, question]));

    const entry: CertIndex = {
        manifest: config.manifest,
        cheatSheets: config.cheatSheets,
        domainsByNumber,
        topicsBySlug,
        questionsById,
    };
    indexCache.set(id, entry);
    return entry;
}

const defaultConfig = getCertificationConfig(DEFAULT_CERTIFICATION_ID);
export const CURRICULUM = defaultConfig.manifest.taxonomy;
export const cheatSheets = defaultConfig.cheatSheets;
export const TOTALS = defaultConfig.manifest.totals;
export const manifest = defaultConfig.manifest;
export const EXAM_GUIDE_URL = CURRICULUM.examGuideUrl
    ?? defaultConfig.defaultExamGuideUrl;

export function topicKey(domainNumber: number | string, topicSlug: string) {
    return `${domainNumber}:${topicSlug}`;
}

export function getCheatSheets(certId: string = DEFAULT_CERTIFICATION_ID) {
    return getIndex(certId).cheatSheets;
}

export function getCheatSheet(id: string | undefined, certId: string = DEFAULT_CERTIFICATION_ID) {
    return getIndex(certId).cheatSheets.find((sheet) => sheet.id === id);
}

export function getTotals(certId: string = DEFAULT_CERTIFICATION_ID) {
    return getIndex(certId).manifest.totals;
}

export function getManifest(certId: string = DEFAULT_CERTIFICATION_ID) {
    return getIndex(certId).manifest;
}

export function getExamGuideUrl(certId: string = DEFAULT_CERTIFICATION_ID) {
    const config = getCertificationConfig(certId);
    return config.manifest.taxonomy.examGuideUrl ?? config.defaultExamGuideUrl;
}

export function getDomains(certId: string = DEFAULT_CERTIFICATION_ID) {
    return getIndex(certId).manifest.taxonomy.domains;
}

export function getDomain(domainNumber: number | string, certId: string = DEFAULT_CERTIFICATION_ID) {
    return getIndex(certId).domainsByNumber.get(Number(domainNumber)) ?? null;
}

/** Topics of a domain sorted for display: largest verified pool first. */
export function getTopics(domainNumber: number | string, certId: string = DEFAULT_CERTIFICATION_ID) {
    return getDomain(domainNumber, certId)?.topics ?? [];
}

export function getTopic(domainNumber: number | string, topicSlug: string, certId: string = DEFAULT_CERTIFICATION_ID) {
    return getIndex(certId).topicsBySlug.get(topicKey(Number(domainNumber), topicSlug)) ?? null;
}

/** Practice-eligible questions for a topic, in manifest (numeric id) order. */
export function getTopicQuestions(topic: Topic | null | undefined, certId: string = DEFAULT_CERTIFICATION_ID) {
    if (!topic) return [];
    const { questionsById } = getIndex(certId);
    return topic.questionIds.map((id) => questionsById.get(id)).filter((question): question is PracticeQuestion => question !== undefined);
}

export function getQuestion(id: string, certId: string = DEFAULT_CERTIFICATION_ID) {
    return getIndex(certId).questionsById.get(id) ?? null;
}

/**
 * Domain filtering: which domains have practice content, with real counts.
 * `verified` comes from the manifest; `unverified` is the number of questions
 * in that domain that are blocked or not yet fact-checked. The UI shows the
 * two separately and must never add them together as progress.
 */
export function domainSummaries(certId: string = DEFAULT_CERTIFICATION_ID) {
    return getDomains(certId).map((domain) => {
        const verified = domain.topics.reduce((total, topic) => total + topic.verifiedCount, 0);
        return {
            number: domain.number,
            label: domain.label,
            name: domain.name,
            weightPercent: domain.weightPercent,
            taskStatements: domain.taskStatements,
            topicCount: domain.topics.length,
            verified,
            unverified: domain.unverifiedCount ?? 0,
            topics: domain.topics,
        };
    });
}

export function getPracticeQuestions(certId: string = DEFAULT_CERTIFICATION_ID) {
    return getIndex(certId).manifest.practiceQuestions;
}
