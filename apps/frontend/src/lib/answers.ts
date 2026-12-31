/**
 * Answer evaluation and runtime option shuffling for practice questions.
 *
 * The learning manifest stores answers as arrays of option letters (e.g. ["A"]
 * or ["A","E"]); selection state is also an array of letters. Correctness is
 * exact set equality, matching how the existing simulator grades multi-answer
 * questions: the same letters must be selected, no more and no less.
 */

const OPTION_LABELS = ['A', 'B', 'C', 'D', 'E', 'F'];

/** Does this question require selecting more than one option? */
export function isMultiAnswer(question: { answer?: unknown } | null | undefined) {
    return Array.isArray(question?.answer) && question.answer.length > 1;
}

/**
 * @param {{ answer?: string[] }} question
 * @param {string[]} selectedIds letters the learner selected
 * @returns {boolean} true only when the selected set equals the answer set
 */
export function evaluateAnswer(question: { answer?: unknown } | null | undefined, selectedIds: unknown) {
    const answer = Array.isArray(question?.answer) ? question.answer : [];
    const selected = Array.isArray(selectedIds) ? selectedIds : [];

    if (answer.length === 0 || selected.length === 0) return false;
    if (answer.length !== selected.length) return false;

    const selectedSet = new Set(selected);
    return answer.every((letter) => selectedSet.has(letter));
}

/** Human-readable label for an answer, e.g. "A" or "A and C". */
export function formatAnswer(answer: unknown) {
    if (!Array.isArray(answer) || answer.length === 0) return '';
    return answer.join(' and ');
}

/**
 * Shuffle a question's presented options while preserving exact answer keys
 * and per-option `whyOthersWrong` explanations.
 */
export function shuffleQuestionOptions<
    T extends {
        options: { id: string; text: string }[];
        answer: string[];
        explanation?: unknown;
    },
>(question: T, randomFn: () => number = Math.random): T {
    if (!Array.isArray(question.options) || question.options.length < 2) {
        return question;
    }

    const originalOptions = [...question.options];
    // Fisher-Yates shuffle on a copy
    for (let i = originalOptions.length - 1; i > 0; i -= 1) {
        const j = Math.floor(randomFn() * (i + 1));
        [originalOptions[i], originalOptions[j]] = [originalOptions[j], originalOptions[i]];
    }

    const answerSet = new Set(Array.isArray(question.answer) ? question.answer : []);
    const oldWhyWrong = (
        question.explanation
        && typeof question.explanation === 'object'
        && 'whyOthersWrong' in question.explanation
        && question.explanation.whyOthersWrong
        && typeof question.explanation.whyOthersWrong === 'object'
    )
        ? (question.explanation.whyOthersWrong as Record<string, string>)
        : null;

    const remappedOptions: { id: string; text: string }[] = [];
    const remappedAnswers: string[] = [];
    const remappedWhyWrong: Record<string, string> = {};

    originalOptions.forEach((opt, idx) => {
        const newId = OPTION_LABELS[idx] ?? opt.id;
        remappedOptions.push({ id: newId, text: opt.text });
        if (answerSet.has(opt.id)) {
            remappedAnswers.push(newId);
        } else if (oldWhyWrong && oldWhyWrong[opt.id]) {
            remappedWhyWrong[newId] = oldWhyWrong[opt.id];
        }
    });

    remappedAnswers.sort();

    return {
        ...question,
        options: remappedOptions,
        answer: remappedAnswers,
        ...(oldWhyWrong
            ? {
                explanation: {
                    ...(question.explanation as Record<string, unknown>),
                    whyOthersWrong: remappedWhyWrong,
                },
            }
            : {}),
    };
}
