/**
 * Centralized certification-aware question eligibility and selection rules.
 *
 * Rules:
 * 1. Curriculum Practice:
 *    - Only questions with factual-verification status "verified" from the
 *      certification's learning manifest.
 *    - Blocked and needs-review questions are never presented as verified content.
 * 2. Exam Simulator:
 *    - Draws on the certification's normalized question bank.
 *    - Excludes blocked questions with corrupted answer keys or incomplete options.
 *    - Clearly distinguishes fact-checked questions from unverified questions.
 * 3. Separation of Concerns:
 *    - Curriculum practice history and simulator history are stored per
 *      certification and are never merged or commingled.
 */

import { type CertificationId, DEFAULT_CERTIFICATION_ID, getCertificationConfig, resolveCertificationId } from './certifications';
import { validateQuestion, ValidationStatus } from './questionValidation';

const verifiedMaps = new Map<CertificationId, Map<string, ReturnType<typeof getCertificationConfig>['manifest']['practiceQuestions'][number]>>();

function getVerifiedMap(certId: string = DEFAULT_CERTIFICATION_ID) {
    const id = resolveCertificationId(certId);
    const existing = verifiedMaps.get(id);
    if (existing) return existing;
    const config = getCertificationConfig(id);
    const map = new Map(config.manifest.practiceQuestions.map((q) => [q.id, q]));
    verifiedMaps.set(id, map);
    return map;
}

/**
 * Check if a question is eligible for curriculum practice.
 * Must be present in the manifest and strictly valid.
 */
export function isCurriculumEligible(question: { id?: unknown } | null | undefined, certId: string = DEFAULT_CERTIFICATION_ID) {
    if (!question || typeof question.id !== 'string') return false;
    const verified = getVerifiedMap(certId).get(question.id);
    if (!verified) return false;
    const validation = validateQuestion(verified);
    return validation.status === ValidationStatus.VALID;
}

/**
 * Check if a question is eligible for the full exam simulator.
 * Excludes blocked questions with corrupted answer keys or missing options.
 */
export function isSimulatorEligible(question: Parameters<typeof validateQuestion>[0]) {
    const validation = validateQuestion(question);
    return validation.status !== ValidationStatus.BLOCKED;
}

/** Get all verified questions eligible for curriculum practice. */
export function getCurriculumQuestions(certId: string = DEFAULT_CERTIFICATION_ID) {
    return getCertificationConfig(certId).manifest.practiceQuestions.filter((q) => isCurriculumEligible(q, certId));
}

/**
 * Get all valid questions for the exam simulator for a certification.
 * Filters out blocked questions and attaches `isVerified` + `domainNumber`.
 */
export function getSimulatorQuestions(certId: string = DEFAULT_CERTIFICATION_ID) {
    const config = getCertificationConfig(certId);
    const verifiedMap = getVerifiedMap(certId);
    const domainById = config.domainsById;

    return config.normalizedQuestions
        .filter(isSimulatorEligible)
        .map((q) => {
            const isVerified = verifiedMap.has(q.id);
            const domainNumber = domainById[q.id] ?? null;
            return {
                ...q,
                isVerified,
                domainNumber,
                options: Array.isArray(q.options) ? q.options : [],
                answer: Array.isArray(q.answer) ? q.answer : (typeof q.answer === 'string' ? String(q.answer).split('') : []),
            };
        });
}

/**
 * Retrieve a question by ID from a certification's question bank.
 */
export function getAnyQuestionById(id: string, certId: string = DEFAULT_CERTIFICATION_ID) {
    if (!id) return null;
    const config = getCertificationConfig(certId);
    const domainById = config.domainsById;
    const verified = getVerifiedMap(certId).get(id);
    if (verified) {
        return {
            ...verified,
            isVerified: true,
            domainNumber: domainById[id] ?? null,
        };
    }
    const found = config.normalizedQuestions.find((q) => q.id === id);
    if (found) {
        return {
            ...found,
            isVerified: false,
            domainNumber: domainById[id] ?? null,
        };
    }
    return null;
}
