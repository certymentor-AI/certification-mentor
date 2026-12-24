import type { BommaLearningContext } from '../types';
import { getTopic, getTopicQuestions, getPracticeQuestions } from '../../../lib/curriculum';
import { isMultiAnswer } from '../../../lib/answers';

/**
 * Pick one real verified single-choice question from the curriculum manifest
 * matching the student's current lesson topic (or general pool as fallback).
 *
 * @param {import('../types/index').BommaLearningContext} context
 * @param {string[]} [excludeIds]
 * @returns {object | null}
 */
export function pickPopQuizQuestion(context: BommaLearningContext, excludeIds: string[] = []) {
    let pool: ReturnType<typeof getPracticeQuestions> = [];
    if (context?.domainNumber && context?.moduleId) {
        const topic = getTopic(context.domainNumber, context.moduleId);
        pool = getTopicQuestions(topic);
    }
    if (!pool || pool.length === 0) {
        pool = getPracticeQuestions();
    }
    if (!pool || pool.length === 0) return null;

    const singleChoice = pool.filter((q) => !isMultiAnswer(q) && Array.isArray(q.options) && q.options.length > 0);
    const candidates = singleChoice.length > 0 ? singleChoice : pool;
    const unseen = candidates.filter((q) => !excludeIds.includes(q.id));
    const finalPool = unseen.length > 0 ? unseen : candidates;

    const picked = finalPool[Math.floor(Math.random() * finalPool.length)];
    if (!picked) return null;

    return {
        id: picked.id,
        text: picked.text,
        options: picked.options,
        answer: picked.answer,
        explanation: picked.explanation,
        examTip: picked.examTip,
    };
}
