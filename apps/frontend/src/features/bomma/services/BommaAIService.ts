import type { BommaLearningContext } from '../types';
import { checkOllama, cleanMarkdown } from '../../../lib/ollama';
import { getPersonalizedRevisionContext } from '../../../lib/aiKnowledge';
import { suggestNextStep } from '../../../lib/nextStep';
import { BOMMA_SYSTEM_PROMPT } from '../config/personality';
import { BEHAVIOUR_CONFIG } from '../config/behaviour';
import { validateEmotion } from '../engine/TransitionRules';
import { formatContextForPrompt } from './BommaContextService';

const OLLAMA_BASE = 'http://localhost:11434';
const MAX_HISTORY_MESSAGES = 12;
export const BOMMA_MAX_INPUT_LENGTH = 4000;

let lastRequestTimestamp = 0;

/**
 * Reset internal rate-limit state (for unit tests).
 */
export function resetRateLimiter() {
    lastRequestTimestamp = 0;
}

/**
 * Parse and validate an AI response for optional `[EMOTION: ...]` tag.
 * Strips the tag from the visible message and validates the emotion enum.
 *
 * @param {string} rawText
 * @returns {{ message: string, emotion: import('../types/index').BommaEmotion }}
 */
export function parseBommaResponse(rawText: unknown) {
    const text = String(rawText || '').trim();
    const match = text.match(/\[EMOTION:\s*(neutral|active|laughing|confused|sleepy)\s*\]\s*$/i);
    if (!match) {
        return { message: cleanMarkdown(text), emotion: 'active' };
    }
    const stripped = text.slice(0, match.index).trim();
    const validated = validateEmotion(match[1].toLowerCase());
    return {
        message: cleanMarkdown(stripped),
        emotion: validated === 'sleepy' ? 'neutral' : validated,
    };
}

/**
 * Sanitize user input before sending.
 * @param {string} input
 * @returns {string}
 */
export function validateUserMessage(input: string) {
    if (typeof input !== 'string') {
        throw new Error('Message must be text.');
    }
    const trimmed = input.trim();
    if (!trimmed) {
        throw new Error('Please type a message or pick a quick action first.');
    }
    if (trimmed.length > BOMMA_MAX_INPUT_LENGTH) {
        throw new Error(`Message exceeds the ${BOMMA_MAX_INPUT_LENGTH}-character limit.`);
    }
    return trimmed;
}

/**
 * Build an explicitly labelled Demo Mode response grounded in real curriculum/progress data
 * when no local Ollama AI provider is running.
 *
 * @param {string} userText
 * @param {import('../types/index').BommaLearningContext} context
 * @returns {import('../types/index').BommaResponse}
 */
export function buildDemoModeResponse(userText: string, context: BommaLearningContext) {
    const q = userText.toLowerCase();

    if (context?.isAssessmentActive && (q.includes('answer') || q.includes('which option') || q.includes('hint'))) {
        return {
            message: `[Demo Mode] Since you're in an active assessment, I won't give away the answer! Focus on the key AWS requirement in the question (cost, security, managed vs. self-managed, or global vs. regional) and eliminate options that don't match.`,
            emotion: 'active',
            isDemo: true,
        };
    }

    if (q.includes('iam')) {
        return {
            message: `[Demo Mode] Think of AWS IAM as the security guard for your AWS account! It controls authentication (who you are via users, groups, and roles) and authorization (what you're allowed to do via JSON policies).`,
            emotion: 'active',
            isDemo: true,
        };
    }

    if (q.includes('next') || q.includes('today') || q.includes('resume') || q.includes('learn')) {
        const next = suggestNextStep();
        if (next?.topic) {
            return {
                message: `[Demo Mode] Your best next step is "${next.topic.name}" in Domain ${next.domain.number} (${next.kind === 'retry' ? 'you have questions to retry there' : 'ready to continue'}). Want to jump in?`,
                emotion: 'active',
                suggestedActions: [
                    {
                        id: 'go-next-topic',
                        label: `Open ${next.topic.name} →`,
                        kind: 'navigate',
                        to: `/learn/${next.domain.number}/${next.topic.slug}`,
                    },
                ],
                isDemo: true,
            };
        }
        return {
            message: `[Demo Mode] You're making great progress on ${context?.currentTopic || 'AWS CLF-C02'}! Try reviewing your missed questions or taking a quick 10-question practice set.`,
            emotion: 'active',
            isDemo: true,
        };
    }

    if (q.includes('tired') || q.includes('break')) {
        return {
            message: `[Demo Mode] You've already attempted ${context?.quizPerformance?.attempted ?? 0} verified questions! A short break helps memory stick — we can do a quick 1-minute recap whenever you're ready.`,
            emotion: 'neutral',
            isDemo: true,
        };
    }

    if (q.includes('celebrate') || q.includes('completed') || q.includes('conquered') || q.includes('progress')) {
        const attempted = context?.quizPerformance?.attempted ?? 0;
        const correct = context?.quizPerformance?.correct ?? 0;
        return {
            message: `[Demo Mode] Way to go! You've attempted ${attempted} verified questions with ${correct} right on the first try. Every topic you finish brings you closer to passing CLF-C02!`,
            emotion: 'laughing',
            isDemo: true,
        };
    }

    if (q.includes('challenge') || q.includes('quiz me')) {
        return {
            message: `[Demo Mode] Quick challenge: Which AWS service records API calls and account activity for governance and auditing, rather than performance metrics? (Hint: Think CloudWatch vs. CloudTrail!)`,
            emotion: 'active',
            isDemo: true,
        };
    }

    if (q.includes('revise') || q.includes('weakness') || q.includes('prioritize')) {
        const rev = getPersonalizedRevisionContext();
        return {
            message: `[Demo Mode] ${rev.summaryText} Connect a local Ollama model for full interactive tutoring.`,
            emotion: 'neutral',
            isDemo: true,
        };
    }

    if (q.length < 4 || q === '???' || q === '?') {
        return {
            message: `[Demo Mode] Hmm, I didn't quite catch that! Could you share which AWS service or ${context?.currentTopic || 'CLF-C02'} concept you'd like to explore?`,
            emotion: 'confused',
            isDemo: true,
        };
    }

    const topicLabel = context?.currentTopic || 'AWS Cloud Practitioner (CLF-C02)';
    return {
        message: `[Demo Mode — no local Ollama AI detected] You're currently on ${topicLabel}. To unlock live AI tutoring, start Ollama locally (http://localhost:11434) with a model like llama3.2. Meanwhile, I can still guide you to your next study step or quiz you!`,
        emotion: 'neutral',
        isDemo: true,
    };
}

/**
 * Send a conversation turn to the active AI provider (Ollama) or fall back to explicit Demo Mode.
 *
 * @param {object} params
 * @param {Array<{role: 'user' | 'assistant', content: string}>} params.messages
 * @param {import('../types/index').BommaLearningContext} params.context
 * @param {(partialText: string) => void} [params.onToken]
 * @param {AbortSignal} [params.signal]
 * @param {() => Promise<{ok: boolean, model: string|null}>} [params.checkProvider]
 * @param {typeof fetch} [params.fetchImpl]
 * @returns {Promise<import('../types/index').BommaResponse>}
 */
export async function sendBommaMessage({
    messages,
    context,
    onToken,
    signal,
    checkProvider = checkOllama,
    fetchImpl = typeof fetch !== 'undefined' ? fetch : null,
}: {
    messages: { role: string; content: string }[];
    context: BommaLearningContext;
    onToken?: (text: string) => void;
    signal?: AbortSignal;
    checkProvider?: () => Promise<{ ok: boolean; model: string | null }>;
    fetchImpl?: typeof fetch | null;
}): Promise<import('../types').BommaResponse> {
    if (!Array.isArray(messages) || messages.length === 0) {
        throw new Error('Conversation cannot be empty.');
    }

    const lastMsg = messages[messages.length - 1];
    const cleanInput = validateUserMessage(lastMsg.content);

    const now = Date.now();
    if (now - lastRequestTimestamp < BEHAVIOUR_CONFIG.minAiRequestIntervalMs) {
        throw new Error('Hold on a moment — Bomma is catching up!');
    }
    lastRequestTimestamp = now;

    // Check if local Ollama is available
    const status = await checkProvider();
    if (!status.ok || !status.model || !fetchImpl) {
        const demo = buildDemoModeResponse(cleanInput, context);
        if (onToken) onToken(demo.message);
        return demo;
    }

    const contextBlock = formatContextForPrompt(context);
    const trimmedHistory = messages
        .slice(-MAX_HISTORY_MESSAGES)
        .map(({ role, content }) => ({ role, content: String(content).slice(0, BOMMA_MAX_INPUT_LENGTH) }));

    const body = {
        model: status.model,
        messages: [
            { role: 'system', content: `${BOMMA_SYSTEM_PROMPT}\n\n${contextBlock}` },
            ...trimmedHistory,
        ],
        stream: true,
        options: {
            num_predict: 320,
        },
    };

    const timeoutSignal = AbortSignal.timeout(30000);
    const combinedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

    let full = '';
    try {
        const res = await fetchImpl(`${OLLAMA_BASE}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            signal: combinedSignal,
        });

        if (!res.ok) {
            throw new Error(`AI provider returned status ${res.status}.`);
        }

        if (!res.body) throw new Error('Missing response stream');
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        const processLine = (line: string) => {
            if (!line.trim()) return;
            let parsed;
            try {
                parsed = JSON.parse(line);
            } catch {
                return;
            }
            if (parsed?.error) {
                throw new Error(`AI provider error: ${parsed.error}`);
            }
            const token = parsed?.message?.content ?? '';
            if (token) {
                full += token;
                if (onToken) {
                    const { message } = parseBommaResponse(full);
                    onToken(message);
                }
            }
        };

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() ?? '';
            for (const line of lines) {
                processLine(line);
            }
        }
        processLine(buffer);
    } catch (err) {
        if (!(err instanceof Error)) throw err;
        // Re-throw explicit user cancellation
        if (err.name === 'AbortError' && signal?.aborted) {
            throw err;
        }
        // If Ollama timed out or errored before streaming any response, fall back to Demo Mode
        if (!full) {
            const demo = buildDemoModeResponse(cleanInput, context);
            if (onToken) onToken(demo.message);
            return demo;
        }
        throw err;
    }

    const parsed = parseBommaResponse(full);
    const q = cleanInput.toLowerCase();
    let suggestedActions;
    if (q.includes('next') || q.includes('today') || q.includes('resume') || q.includes('recommend')) {
        const next = suggestNextStep();
        if (next?.topic) {
            suggestedActions = [
                {
                    id: 'go-next-topic',
                    label: `Open ${next.topic.name} →`,
                    kind: 'navigate',
                    to: `/learn/${next.domain.number}/${next.topic.slug}`,
                },
            ];
        }
    }

    return {
        message: parsed.message || 'I am here! Could you rephrase that?',
        emotion: parsed.emotion,
        suggestedActions,
        isDemo: false,
    };
}
