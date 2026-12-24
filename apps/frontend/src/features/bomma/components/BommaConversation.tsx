import type { Message, BommaLearningContext, BommaAction } from '../types';
import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { BOMMA_MAX_INPUT_LENGTH } from '../services/BommaAIService';
import BommaQuickActions from './BommaQuickActions';
import { connectOllama } from '../../../lib/ollama';

export default function BommaConversation({
    messages,
    isStreaming,
    isDemoMode,
    error,
    context,
    onSend,
    onAnswerQuiz,
    onCancel,
    onClearError,
    onSelectQuickAction,
}: {
    messages: Message[];
    isStreaming: boolean;
    isDemoMode: boolean;
    error: string | null;
    context: BommaLearningContext;
    onSend: (text: string) => void;
    onAnswerQuiz: (id: number, option: string) => void;
    onCancel: () => void;
    onClearError: () => void;
    onSelectQuickAction: (action: BommaAction) => void;
}) {
    const [input, setInput] = useState('');
    const [connection, setConnection] = useState<'idle' | 'connecting' | 'connected' | 'failed'>('idle');
    const endRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLTextAreaElement>(null);
    const navigate = useNavigate();

    useEffect(() => {
        endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, isStreaming]);

    useEffect(() => {
        const timer = setTimeout(() => inputRef.current?.focus(), 140);
        return () => clearTimeout(timer);
    }, []);

    const handleSubmit = (e: React.SyntheticEvent) => {
        e.preventDefault();
        const text = input.trim();
        if (!text || isStreaming) return;
        setInput('');
        onSend(text);
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSubmit(e);
        }
    };

    const handleActionClick = (action: BommaAction) => {
        if (action.kind === 'navigate' && action.to) {
            navigate(action.to);
            return;
        }
        if (action.prompt) {
            onSend(action.prompt);
        }
    };

    const lastAssistantIdx = messages.reduce(
        (acc, m, idx) => (m.role === 'assistant' && m.content ? idx : acc),
        -1
    );

    return (
        <div className="bomma-conv">
            <div className="bomma-conv__messages" role="log" aria-live="polite" aria-label="Conversation with Bomma">
                {messages.length === 0 && (
                    <div className="bomma-conv__intro">
                        <p className="bomma-conv__greeting">
                            Hey! I&apos;m Bomma, your AWS CLF-C02 study companion.
                            {context?.currentTopic
                                ? ` Looks like we're exploring ${context.currentTopic}.`
                                : ' Ready to tackle a topic together?'}
                        </p>
                    </div>
                )}

                {messages.map((msg, idx) => {
                    if (msg.role === 'assistant' && !msg.content && !msg.quiz) return null;
                    const isLatestAssistant = idx === lastAssistantIdx && !isStreaming && !msg.quiz;

                    return (
                        <div
                            key={msg.id}
                            className={`bomma-msg bomma-msg--${msg.role}`}
                        >
                            <div className="bomma-msg__bubble">
                                {msg.content}
                            </div>

                            {msg.quiz && (
                                <div className="bomma-quiz-card">
                                    <p className="bomma-quiz-card__q">{msg.quiz.text}</p>
                                    <div className="bomma-quiz-card__options">
                                        {msg.quiz.options.map((opt) => {
                                            const chosen = msg.quizState?.selectedOptionId === opt.id;
                                            const correctAnswer = Array.isArray(msg.quiz?.answer)
                                                ? msg.quiz?.answer.includes(opt.id)
                                                : msg.quiz?.answer === opt.id;
                                            let stateClass = '';
                                            if (msg.quizState) {
                                                if (correctAnswer) stateClass = 'is-correct';
                                                else if (chosen) stateClass = 'is-wrong';
                                            }
                                            return (
                                                <button
                                                    key={opt.id}
                                                    type="button"
                                                    disabled={Boolean(msg.quizState)}
                                                    className={`bomma-quiz-opt ${stateClass}`.trim()}
                                                    onClick={() => onAnswerQuiz(msg.id, opt.id)}
                                                >
                                                    <span className="bomma-quiz-opt__id">{opt.id}</span>
                                                    <span>{opt.text}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                    {msg.quizState && (
                                        <p className={`bomma-quiz-card__feedback ${msg.quizState.isCorrect ? 'is-ok' : 'is-warn'}`}>
                                            {msg.quizState.isCorrect
                                                ? 'Nice! You nailed it.'
                                                : 'Good try — here is the key takeaway:'}{' '}
                                            {typeof msg.quiz.explanation === 'object'
                                                ? (msg.quiz.explanation?.whyCorrect || msg.quiz.explanation?.summary || '')
                                                : (msg.quiz.explanation || '')}
                                        </p>
                                    )}
                                </div>
                            )}

                            {Array.isArray(msg.suggestedActions) && msg.suggestedActions.length > 0 && (
                                <div className="bomma-msg__actions">
                                    {msg.suggestedActions.map((act) => (
                                        <button
                                            key={act.id}
                                            type="button"
                                            className="bomma-action-btn"
                                            onClick={() => handleActionClick(act)}
                                        >
                                            {act.label}
                                        </button>
                                    ))}
                                </div>
                            )}

                            {isLatestAssistant && (
                                <div className="bomma-followups">
                                    <button
                                        type="button"
                                        className="bomma-followup-btn"
                                        onClick={() => onSend('Explain that with a simpler everyday analogy.')}
                                    >
                                        Simpler analogy
                                    </button>
                                    <button
                                        type="button"
                                        className="bomma-followup-btn"
                                        onClick={() => onSend('What is the common AWS CLF-C02 exam trap here?')}
                                    >
                                        Exam trap?
                                    </button>
                                </div>
                            )}

                            {msg.role === 'assistant' && msg.isDemo && (
                                <span className="bomma-msg__meta">Demo Mode</span>
                            )}
                        </div>
                    );
                })}

                {isStreaming && (
                    <div className="bomma-conv__thinking" aria-label="Bomma is thinking">
                        <span></span><span></span><span></span>
                    </div>
                )}

                {error && (
                    <div className="bomma-conv__error" role="alert">
                        <span>{error}</span>
                        <button type="button" onClick={onClearError} aria-label="Dismiss error">
                            ×
                        </button>
                    </div>
                )}

                <div ref={endRef} />
            </div>

            {isDemoMode && (
                <div className="bomma-conv__demo-notice">
                    {connection === 'connected' ? 'Local AI connected. Send your next message.' : (
                        <details>
                            <summary>Demo mode · Connect local AI</summary>
                            <form onSubmit={async event => {
                                event.preventDefault();
                                const form = event.currentTarget;
                                const key = String(new FormData(form).get('accessKey'));
                                form.reset();
                                setConnection('connecting');
                                setConnection(await connectOllama(key) ? 'connected' : 'failed');
                            }}>
                                <input type="password" name="accessKey" placeholder="Local AI access key"
                                    aria-label="Local AI access key" autoComplete="off" required />
                                <button type="submit" disabled={connection === 'connecting'}>Connect</button>
                            </form>
                            {connection === 'failed' && <p role="alert">Check the key and that Ollama has a model running.</p>}
                        </details>
                    )}
                </div>
            )}

            <BommaQuickActions
                pageType={context?.pageType}
                disabled={isStreaming}
                onSelectAction={onSelectQuickAction}
            />

            <form className="bomma-composer" onSubmit={handleSubmit}>
                <textarea
                    ref={inputRef}
                    className="bomma-composer__input"
                    rows={1}
                    maxLength={BOMMA_MAX_INPUT_LENGTH}
                    placeholder="Ask Bomma anything about AWS…"
                    aria-label="Message Bomma"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    disabled={isStreaming}
                />
                {isStreaming ? (
                    <button
                        type="button"
                        className="bomma-composer__btn bomma-composer__btn--stop"
                        onClick={onCancel}
                        aria-label="Stop generating"
                        title="Stop generating"
                    >
                        <i className="fa-solid fa-stop" aria-hidden="true"></i>
                    </button>
                ) : (
                    <button
                        type="submit"
                        className="bomma-composer__btn"
                        disabled={!input.trim()}
                        aria-label="Send message"
                        title="Send message"
                    >
                        <i className="fa-solid fa-paper-plane" aria-hidden="true"></i>
                    </button>
                )}
            </form>
        </div>
    );
}
