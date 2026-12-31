import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { getProjectDirectory, resolveCertConfig } from './certConfig.mjs';

const argv = process.argv.slice(2);
const cert = resolveCertConfig(argv);
const projectDirectory = getProjectDirectory();
const sourcePath = cert.sourcePath;
const normalizedPath = path.join(cert.dataDir, 'questions.normalized.json');
const reportPath = cert.questionDataReportPath;
const strictDistribution = argv.includes('--strict-distribution') || cert.id !== 'clf-c02';

const validOptionIds = new Set(['A', 'B', 'C', 'D', 'E']);
const embeddedOptionPattern = /^\s*[•*-]\s*([A-E])\.\s*(.+?)\s*$/i;

function cleanText(value) {
    return typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : '';
}

function stripMetadata(text) {
    return text.replace(/^\s*Topic\s+\d+\s*\n+/i, '').trim();
}

function recoverEmbeddedOptions(text, existingOptions) {
    if (Array.isArray(existingOptions) && existingOptions.length > 0) {
        return { text: stripMetadata(text), options: existingOptions, recovered: false };
    }

    const lines = cleanText(text).split('\n');
    const firstOptionIndex = lines.findIndex((line) => embeddedOptionPattern.test(line));
    if (firstOptionIndex === -1) {
        return { text: stripMetadata(text), options: existingOptions, recovered: false };
    }

    const optionLines = lines.slice(firstOptionIndex);
    const recoveredOptions = optionLines.map((line) => {
        const match = line.match(embeddedOptionPattern);
        return match ? { id: match[1].toUpperCase(), text: match[2].trim() } : null;
    });

    if (recoveredOptions.some((option) => option === null)) {
        return { text: stripMetadata(text), options: existingOptions, recovered: false };
    }

    return {
        text: stripMetadata(lines.slice(0, firstOptionIndex).join('\n')),
        options: recoveredOptions,
        recovered: true,
    };
}

function normalizeAnswer(originalAnswer) {
    if (typeof originalAnswer !== 'string') {
        return { answer: [], normalized: false, valid: false };
    }

    const candidate = originalAnswer.trim().toUpperCase();
    if (!/^[A-E]+$/.test(candidate)) {
        return { answer: [], normalized: false, valid: false };
    }

    return {
        answer: [...new Set(candidate.split(''))],
        normalized: true,
        valid: true,
    };
}

function addIssue(issues, issue) {
    if (!issues.includes(issue)) {
        issues.push(issue);
    }
}

const { examQuestions } = await import(pathToFileURL(sourcePath));

if (!Array.isArray(examQuestions)) {
    throw new TypeError('examQuestions must be an array');
}

const normalizedQuestions = [];
const duplicateIdCounts = new Map();
const duplicateTextCounts = new Map();

for (const question of examQuestions) {
    const id = typeof question?.id === 'string' ? question.id.trim() : '';
    const rawText = cleanText(question?.text);
    const recovered = recoverEmbeddedOptions(rawText, question?.options);
    const originalAnswer = typeof question?.answer === 'string' ? question.answer : question?.answer ?? null;
    const answerResult = normalizeAnswer(originalAnswer);
    const options = Array.isArray(recovered.options)
        ? recovered.options.map((option) => ({
            id: typeof option?.id === 'string' ? option.id.trim().toUpperCase() : option?.id ?? null,
            text: cleanText(option?.text),
        }))
        : [];
    const issues = [];

    if (!id) addIssue(issues, 'missing_question_id');
    if (!recovered.text) addIssue(issues, 'missing_question_text');
    if (options.length === 0) addIssue(issues, 'empty_options');
    if (options.length < 2) addIssue(issues, 'fewer_than_two_options');

    const optionIds = options.map((option) => option.id);
    if (optionIds.some((optionId) => !validOptionIds.has(optionId))) {
        addIssue(issues, 'invalid_option_id');
    }
    if (new Set(optionIds).size !== optionIds.length) {
        addIssue(issues, 'duplicate_option_id');
    }

    if (!answerResult.valid) {
        addIssue(issues, 'invalid_answer_format');
        addIssue(issues, 'answer_not_recovered');
    } else if (answerResult.answer.some((answerId) => !optionIds.includes(answerId))) {
        addIssue(issues, 'answer_references_missing_option');
    }

    if (/\n\s*[•*-]\s*[A-E]\.\s*/i.test(recovered.text)) {
        addIssue(issues, 'embedded_options_in_text');
    }

    if (id) duplicateIdCounts.set(id, (duplicateIdCounts.get(id) ?? 0) + 1);
    if (recovered.text) duplicateTextCounts.set(recovered.text, (duplicateTextCounts.get(recovered.text) ?? 0) + 1);

    normalizedQuestions.push({
        id,
        text: recovered.text,
        options,
        answer: answerResult.answer,
        originalAnswer,
        explanation: typeof question?.explanation === 'string' ? question.explanation : question?.explanation ?? '',
        quality: {
            status: issues.length === 0 ? 'clean' : 'needs-review',
            issues,
        },
        _recoveredOptions: recovered.recovered,
        _normalizedAnswer: answerResult.normalized,
    });
}

for (const question of normalizedQuestions) {
    if (question.id && duplicateIdCounts.get(question.id) > 1) {
        addIssue(question.quality.issues, 'duplicate_question_id');
    }
    if (question.text && duplicateTextCounts.get(question.text) > 1) {
        addIssue(question.quality.issues, 'duplicate_question_text');
    }
    question.quality.status = question.quality.issues.length === 0 ? 'clean' : 'needs-review';
    delete question._recoveredOptions;
    delete question._normalizedAnswer;
}

function computeAnswerDistribution(questions) {
    const single = { A: 0, B: 0, C: 0, D: 0, E: 0 };
    const multi = {};
    let singleTotal = 0;
    let multiTotal = 0;

    for (const question of questions) {
        const ans = Array.isArray(question.answer) ? [...question.answer].sort() : [];
        if (ans.length === 0) continue;
        if (ans.length === 1) {
            singleTotal += 1;
            const letter = ans[0];
            single[letter] = (single[letter] ?? 0) + 1;
        } else {
            multiTotal += 1;
            const key = ans.join('');
            multi[key] = (multi[key] ?? 0) + 1;
        }
    }

    const activeSingleLetters = ['A', 'B', 'C', 'D'].map((letter) => single[letter]);
    const maxSingleCount = singleTotal > 0 ? Math.max(...activeSingleLetters, single.E) : 0;
    const minSingleCount = singleTotal > 0 ? Math.min(...activeSingleLetters) : 0;
    const maxSingleShare = singleTotal > 0 ? Number((maxSingleCount / singleTotal).toFixed(4)) : 0;
    const minSingleShare = singleTotal > 0 ? Number((minSingleCount / singleTotal).toFixed(4)) : 0;

    const multiValues = Object.values(multi);
    const maxMultiPairShare = multiTotal > 0 ? Number((Math.max(...multiValues) / multiTotal).toFixed(4)) : 0;
    const uniqueMultiCombinations = Object.keys(multi).length;

    const qualityIssues = [];
    if (singleTotal >= 20 && maxSingleShare > 0.35) {
        qualityIssues.push(`single_answer_skewed_max_share:${maxSingleShare}`);
    }
    if (singleTotal >= 20 && minSingleShare < 0.15) {
        qualityIssues.push(`single_answer_underrepresented_min_share:${minSingleShare}`);
    }
    if (multiTotal >= 10 && maxMultiPairShare > 0.35) {
        qualityIssues.push(`multi_answer_skewed_max_share:${maxMultiPairShare}`);
    }
    if (multiTotal >= 10 && uniqueMultiCombinations < 4) {
        qualityIssues.push(`multi_answer_low_variety:${uniqueMultiCombinations}`);
    }

    return {
        singleTotal,
        single,
        maxSingleShare,
        minSingleShare,
        multiTotal,
        multi,
        uniqueMultiCombinations,
        maxMultiPairShare,
        balanced: qualityIssues.length === 0,
        qualityIssues,
    };
}

const reviewItems = normalizedQuestions
    .filter((question) => question.quality.status === 'needs-review')
    .map((question) => ({ id: question.id || null, reasons: question.quality.issues }));

const answerDistribution = computeAnswerDistribution(normalizedQuestions);

const report = {
    certification: cert.id,
    totalQuestions: normalizedQuestions.length,
    cleanQuestions: normalizedQuestions.filter((question) => question.quality.status === 'clean').length,
    needsReview: reviewItems.length,
    questionsWithRecoveredOptions: normalizedQuestions.filter((question, index) => {
        const sourceQuestion = examQuestions[index];
        return (!Array.isArray(sourceQuestion?.options) || sourceQuestion.options.length === 0) && question.options.length > 0;
    }).length,
    questionsWithNormalizedAnswers: normalizedQuestions.filter((question) => question.answer.length > 0).length,
    invalidAnswers: normalizedQuestions.filter((question) => question.quality.issues.includes('invalid_answer_format')).length,
    emptyOptions: normalizedQuestions.filter((question) => question.quality.issues.includes('empty_options')).length,
    duplicateIds: normalizedQuestions.filter((question) => question.quality.issues.includes('duplicate_question_id')).length,
    duplicateTexts: normalizedQuestions.filter((question) => question.quality.issues.includes('duplicate_question_text')).length,
    answerDistribution,
    reviewItems,
};

await fs.mkdir(path.dirname(normalizedPath), { recursive: true });
await fs.mkdir(path.dirname(reportPath), { recursive: true });
await fs.writeFile(normalizedPath, JSON.stringify(normalizedQuestions, null, 2), 'utf8');
await fs.writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

console.log(JSON.stringify({
    certification: cert.id,
    normalizedPath: path.relative(projectDirectory, normalizedPath),
    reportPath: path.relative(projectDirectory, reportPath),
    ...report,
    reviewIds: reviewItems.map((item) => item.id),
}, null, 2));

if (strictDistribution && !answerDistribution.balanced) {
    console.error(`Answer distribution quality check failed for ${cert.id}: ${answerDistribution.qualityIssues.join(', ')}`);
    process.exitCode = 1;
}
