import { useState, useRef, useCallback, useEffect } from 'react';
import { sendBommaMessage } from '../services/BommaAIService.js';
import { pickPopQuizQuestion } from '../services/BommaQuizService.js';
import { playBommaSound } from '../services/BommaSoundService.js';
import { evaluateAnswer } from '../../../lib/answers.js';
import { recordAnswer } from '../../../lib/progress.js';
import { awardFirstTryCorrect } from '../../../lib/economy.js';
import {
    loadBommaConversation,
    saveBommaConversation,
    clearBommaConversation,
} from '../state/BommaStore.js';
import { emitBommaEvent } from '../engine/EventRegistry.js';
import { BOMMA_EVENTS } from '../types/index.js';

/**
 * Manage Bomma conversation history, streaming state, cancellation,
 * suggested navigation actions, and inline verified pop-quizzes.
 */
export function useBommaConversation({ context, emotionEngine, behaviourEngine, soundEnabled = false }) {
    const [messages, setMessages] = useState(() => loadBommaConversation());
    const [isStreaming, setIsStreaming] = useState(false);
    const [isDemoMode, setIsDemoMode] = useState(false);
    const [error, setError] = useState(null);
    const abortRef = useRef(null);

    // Persist conversation across minimize/navigation
    useEffect(() => {
        saveBommaConversation(messages);
    }, [messages]);

    // Cancel any in-flight request on unmount
    useEffect(() => {
        return () => {
            abortRef.current?.abort();
        };
    }, []);

    const cancelRequest = useCallback(() => {
        if (abortRef.current) {
            abortRef.current.abort();
            abortRef.current = null;
        }
        setIsStreaming(false);
        emotionEngine.handleEvent(BOMMA_EVENTS.CONVERSATION_SETTLED);
    }, [emotionEngine]);

    const sendMessage = useCallback(async (rawText) => {
        const text = String(rawText || '').trim();
        if (!text || isStreaming) return;

        setError(null);
        behaviourEngine?.recordUserActivity();

        const isGreeting = /^(hi|hello|hey|good morning|good evening)\b/i.test(text);
        emotionEngine.handleEvent(
            isGreeting ? BOMMA_EVENTS.STUDENT_GREETED : BOMMA_EVENTS.QUESTION_SUBMITTED
        );

        const userMsg = { id: Date.now(), role: 'user', content: text };
        const nextMessages = [...messages, userMsg];
        setMessages(nextMessages);

        emotionEngine.handleEvent(BOMMA_EVENTS.AI_PROCESSING);
        setIsStreaming(true);

        const controller = new AbortController();
        abortRef.current = controller;
        const assistantId = Date.now() + 1;

        setMessages([...nextMessages, { id: assistantId, role: 'assistant', content: '' }]);

        try {
            const response = await sendBommaMessage({
                messages: nextMessages.map(({ role, content }) => ({ role, content })),
                context,
                signal: controller.signal,
                onToken: (partial) => {
                    setMessages([...nextMessages, { id: assistantId, role: 'assistant', content: partial }]);
                },
            });

            setIsDemoMode(Boolean(response.isDemo));
            setMessages([
                ...nextMessages,
                {
                    id: assistantId,
                    role: 'assistant',
                    content: response.message,
                    suggestedActions: response.suggestedActions,
                    isDemo: Boolean(response.isDemo),
                },
            ]);

            if (response.emotion) {
                emotionEngine.applyAISuggestion(response.emotion, 'responding');
            } else {
                emotionEngine.handleEvent(BOMMA_EVENTS.AI_RESPONDED);
            }
        } catch (err) {
            if (err.name === 'AbortError' && controller.signal.aborted) {
                setMessages(nextMessages);
                return;
            }
            setMessages(nextMessages);
            setError(err.message || 'Bomma had trouble reaching the AI service.');
            emotionEngine.handleEvent(BOMMA_EVENTS.QUESTION_AMBIGUOUS);
        } finally {
            setIsStreaming(false);
            abortRef.current = null;
        }
    }, [messages, isStreaming, context, emotionEngine, behaviourEngine]);

    const launchPopQuiz = useCallback((label = 'Quiz me!') => {
        if (isStreaming) return;
        setError(null);
        behaviourEngine?.recordUserActivity();

        const askedIds = messages.map((m) => m.quiz?.id).filter(Boolean);
        const question = pickPopQuizQuestion(context, askedIds);
        if (!question) {
            sendMessage(label);
            return;
        }

        const now = Date.now();
        const userMsg = { id: now, role: 'user', content: label };
        const quizMsg = {
            id: now + 1,
            role: 'assistant',
            content: 'Here is a verified CLF-C02 question — give it a try!',
            quiz: question,
            quizState: null,
        };
        setMessages((prev) => [...prev, userMsg, quizMsg]);
        emotionEngine.handleEvent(BOMMA_EVENTS.OPENED);
    }, [isStreaming, behaviourEngine, messages, context, sendMessage, emotionEngine]);

    const answerPopQuiz = useCallback((messageId, optionId) => {
        setMessages((prev) => prev.map((msg) => {
            if (msg.id !== messageId || !msg.quiz || msg.quizState) return msg;
            const isCorrect = evaluateAnswer(msg.quiz, [optionId]);
            if (context?.domainNumber && context?.moduleId) {
                recordAnswer(
                    { domain: context.domainNumber, slug: context.moduleId, questionId: msg.quiz.id },
                    isCorrect
                );
            }
            if (isCorrect) {
                awardFirstTryCorrect(msg.quiz.id);
            }
            emitBommaEvent(
                isCorrect ? BOMMA_EVENTS.QUIZ_CORRECT : BOMMA_EVENTS.QUIZ_INCORRECT,
                { questionId: msg.quiz.id }
            );
            playBommaSound(isCorrect ? 'celebrate' : 'confused', soundEnabled);
            return {
                ...msg,
                quizState: { selectedOptionId: optionId, isCorrect },
            };
        }));
    }, [context, soundEnabled]);

    const clearHistory = useCallback(() => {
        abortRef.current?.abort();
        setIsStreaming(false);
        setError(null);
        setMessages([]);
        clearBommaConversation();
        emotionEngine.handleEvent(BOMMA_EVENTS.CONVERSATION_SETTLED);
    }, [emotionEngine]);

    return {
        messages,
        isStreaming,
        isDemoMode,
        error,
        sendMessage,
        launchPopQuiz,
        answerPopQuiz,
        cancelRequest,
        clearHistory,
        clearError: () => setError(null),
    };
}
