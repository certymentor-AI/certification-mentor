import clfCheatSheets from '../data/aws/clf-c02/cheat-sheets.json';
import clfManifest from '../data/aws/clf-c02/learning-manifest.json';
import clfDomains from '../data/aws/clf-c02/question-domains.json';
import clfNormalized from '../data/aws/clf-c02/questions.normalized.json';

import aifCheatSheets from '../data/aws/aif-c01/cheat-sheets.json';
import aifManifest from '../data/aws/aif-c01/learning-manifest.json';
import published from '../data/aws/aif-c01/published.json';

export type CertificationId = 'clf-c02' | 'aif-c01';

export interface DomainTopic {
    slug: string;
    name: string;
    domain: number;
    verifiedCount: number;
    unverifiedCount?: number;
    materials: {
        cheatsheets: string[];
        diagram: string | null;
    };
    sourceUrls: string[];
    questionIds: string[];
}

export interface CertificationDomain {
    number: number;
    name: string;
    label: string;
    weightPercent: number;
    taskStatements: { id: string; statement: string }[];
    topics: DomainTopic[];
    unverifiedCount?: number;
}

export interface CertificationQuestion {
    id: string;
    domain: number;
    taskStatement: string | null;
    topic: string;
    concept: string;
    difficulty: string | null;
    text: string;
    options: { id: string; text: string }[];
    answer: string[];
    explanation: {
        summary: string;
        whyCorrect: string;
        whyOthersWrong: Record<string, string | undefined>;
    };
    examTip: string;
    commonTrap: string;
    citation: { url: string; excerpt: string } | null;
}

export interface NormalizedQuestionRecord {
    id: string;
    text: string;
    options: { id: string; text: string }[];
    answer: string[];
    originalAnswer?: string | null;
    explanation: string | { summary?: string; whyCorrect?: string; whyOthersWrong?: Record<string, string> };
    quality: { status: string; issues: string[] };
}

export interface LearningManifestData {
    manifestVersion: string;
    generatedAt: string;
    generator: string;
    source: {
        verificationReport: string;
        verificationReportGeneratedAt: string | null;
        questions: string;
    };
    eligibilityRule: string;
    taxonomy: {
        basis: string;
        examGuideUrl: string | null;
        domains: CertificationDomain[];
    };
    totals: {
        totalQuestions: number;
        practiceEligible: number;
        excluded: {
            'needs-review': number;
            unsupported: number;
            blocked: number;
        };
    };
    practiceQuestions: CertificationQuestion[];
}

export interface CheatSheetEntry {
    domain: number;
    id: string;
    title: string;
    desc: string;
    category?: string;
}

export interface CertificationConfig {
    id: CertificationId;
    code: string;
    provider: string;
    title: string;
    fullName: string;
    basePath: string;
    studyMaterialsBasePath: string;
    defaultExamGuideUrl: string;
    examDetails: {
        level: string;
        durationMinutes: number;
        totalQuestions: number;
        scoredQuestions: number;
        unscoredQuestions: number;
        passingScore: string;
        fee: string;
        validity: string;
        prerequisites: string;
        questionTypes: string;
    };
    manifest: LearningManifestData;
    cheatSheets: CheatSheetEntry[];
    domainsById: Record<string, number>;
    normalizedQuestions: NormalizedQuestionRecord[];
}

// The import manifest supplies the study outline. Only CMS live snapshots supply answers.
export function publishedCurriculum(base: LearningManifestData, questions: CertificationQuestion[]): LearningManifestData {
    const domains = base.taxonomy.domains.map(domain => {
        const inDomain = questions.filter(q => q.domain === domain.number);
        const topics = domain.topics.map(topic => {
            const items = inDomain.filter(q => q.topic === topic.name);
            return {
                ...topic,
                questionIds: items.map(q => q.id),
                verifiedCount: items.length,
                unverifiedCount: Math.max(0, (topic.unverifiedCount ?? 0) - items.length),
                sourceUrls: [...new Set([...topic.sourceUrls, ...items.flatMap(q => q.citation ? [q.citation.url] : [])])],
            };
        });
        return { ...domain, topics, unverifiedCount: topics.reduce((sum, t) => sum + t.unverifiedCount, 0) };
    });
    const pending = domains.reduce((sum, d) => sum + d.unverifiedCount, 0);
    return {
        ...base,
        taxonomy: { ...base.taxonomy, domains },
        practiceQuestions: questions,
        totals: {
            totalQuestions: pending + questions.length,
            practiceEligible: questions.length,
            excluded: { 'needs-review': pending, blocked: 0, unsupported: 0 },
        },
    };
}

const live = published as CertificationQuestion[];
const REGISTRY: Record<CertificationId, CertificationConfig> = {
    'clf-c02': {
        id: 'clf-c02',
        code: 'CLF-C02',
        provider: 'Amazon Web Services',
        title: 'Cloud Practitioner',
        fullName: 'AWS Certified Cloud Practitioner (CLF-C02)',
        basePath: '/aws/clf-c02',
        studyMaterialsBasePath: '/study-materials',
        defaultExamGuideUrl: 'https://d1.awsstatic.com/training-and-certification/docs-cloud-practitioner/AWS-Certified-Cloud-Practitioner_Exam-Guide.pdf',
        examDetails: {
            level: 'Foundational',
            durationMinutes: 90,
            totalQuestions: 65,
            scoredQuestions: 50,
            unscoredQuestions: 15,
            passingScore: '700/1000',
            fee: 'USD $100',
            validity: '3 years',
            prerequisites: 'No formal prerequisites',
            questionTypes: 'Multiple choice and multiple response',
        },
        manifest: clfManifest as unknown as LearningManifestData,
        cheatSheets: clfCheatSheets as CheatSheetEntry[],
        domainsById: clfDomains as Record<string, number>,
        normalizedQuestions: clfNormalized as NormalizedQuestionRecord[],
    },
    'aif-c01': {
        id: 'aif-c01',
        code: 'AIF-C01',
        provider: 'Amazon Web Services',
        title: 'AI Practitioner',
        fullName: 'AWS Certified AI Practitioner (AIF-C01)',
        basePath: '/aws/aif-c01',
        studyMaterialsBasePath: '/study-materials/aif-c01',
        defaultExamGuideUrl: 'https://docs.aws.amazon.com/aws-certification/latest/ai-practitioner-01/ai-practitioner-01.html',
        examDetails: {
            level: 'Foundational',
            durationMinutes: 90,
            totalQuestions: 65,
            scoredQuestions: 50,
            unscoredQuestions: 15,
            passingScore: '700/1000',
            fee: 'USD $100',
            validity: '3 years',
            prerequisites: 'No formal prerequisites',
            questionTypes: 'Multiple choice, multiple response, ordering and matching',
        },
        manifest: publishedCurriculum(aifManifest as unknown as LearningManifestData, live),
        cheatSheets: aifCheatSheets as CheatSheetEntry[],
        domainsById: Object.fromEntries(live.map(q => [q.id, q.domain])),
        normalizedQuestions: live.map(q => ({
            ...q, explanation: q.explanation.whyCorrect || q.explanation.summary,
            quality: { status: 'clean', issues: [] },
        })),
    },
};

export const DEFAULT_CERTIFICATION_ID: CertificationId = 'clf-c02';

export function resolveCertificationId(idOrPath?: string | null): CertificationId {
    if (!idOrPath) return DEFAULT_CERTIFICATION_ID;
    const normalized = String(idOrPath).trim().toLowerCase();
    if (normalized === 'aif-c01' || normalized === 'aws-aif-c01' || normalized.includes('/aws/aif-c01')) {
        return 'aif-c01';
    }
    return 'clf-c02';
}

export function isSupportedCertificationSlug(slug?: string | null): slug is CertificationId {
    if (!slug) return false;
    return slug.toLowerCase() === 'clf-c02' || slug.toLowerCase() === 'aif-c01';
}

export function getCertificationConfig(certId?: string | null): CertificationConfig {
    return REGISTRY[resolveCertificationId(certId)];
}

export function listCertifications(): CertificationConfig[] {
    return Object.values(REGISTRY);
}

/**
 * Build an application route scoped to a certification.
 * CLF-C02 keeps root-level routes (`/learn`, `/practice-questions`, `/flashcards`,
 * `/cheatsheets/:id`) so existing bookmarks and tests stay valid, while other
 * certifications scope under `/aws/<certId>/...`.
 */
export function certRoute(certId: CertificationId, subPath = ''): string {
    const cleanSub = subPath.startsWith('/') ? subPath : `/${subPath}`;
    if (subPath === '' || subPath === '/') {
        return REGISTRY[certId].basePath;
    }
    if (subPath.startsWith('#')) {
        return `${REGISTRY[certId].basePath}${subPath}`;
    }
    if (certId === 'clf-c02') {
        return cleanSub;
    }
    return `${REGISTRY[certId].basePath}${cleanSub}`;
}
