import { useEffect } from 'react';
import { useBomma } from '../hooks/useBomma';
import { EMOTION_CONFIG } from '../config/emotions';
import BommaCharacter from './BommaCharacter';
import BommaSpeechBubble from './BommaSpeechBubble';
import BommaConversation from './BommaConversation';
import BommaSettings from './BommaSettings';
import './BommaCompanion.css';

export default function BommaCompanion() {
    const {
        isOpen,
        isHovered,
        showSettings,
        setShowSettings,
        emotion,
        activity,
        context,
        preferences,
        speechBubble,
        conversation,
        openCompanion,
        minimizeCompanion,
        updatePreferences,
        dismissBubble,
        handleHoverStart,
        handleHoverEnd,
        pokeBomma,
    } = useBomma();

    // Allow Escape key to minimize expanded companion
    useEffect(() => {
        if (!isOpen) return undefined;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                minimizeCompanion();
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [isOpen, minimizeCompanion]);

    if (preferences.hidden) {
        return null;
    }

    const emotionLabel = EMOTION_CONFIG[emotion]?.label || 'Calm & attentive';

    const handleQuickAction = (action: import('../types').BommaAction) => {
        if (!action?.prompt) return;
        if (action.id === 'quiz-me' || action.id === 'quick-challenge') {
            conversation.launchPopQuiz(action.label);
            return;
        }
        conversation.sendMessage(action.prompt);
    };

    return (
        <div
            className="bomma-root"
            data-open={isOpen ? 'true' : 'false'}
            data-domain={context?.domainNumber || ''}
        >
            {!isOpen && (
                <div className="bomma-dock">
                    <BommaSpeechBubble
                        bubble={speechBubble}
                        onClick={openCompanion}
                        onDismiss={dismissBubble}
                    />
                    <button
                        type="button"
                        className="bomma-launcher"
                        onClick={openCompanion}
                        onMouseEnter={handleHoverStart}
                        onMouseLeave={handleHoverEnd}
                        onFocus={handleHoverStart}
                        onBlur={handleHoverEnd}
                        aria-label="Open Bomma learning companion"
                        title="Chat with Bomma"
                    >
                        <div className="bomma-perch">
                            <BommaCharacter
                                emotion={emotion}
                                activity={activity}
                                size="md"
                                isHovered={isHovered}
                                animationsEnabled={preferences.animationsEnabled}
                                className="bomma-perch__character"
                            />
                            <span className="bomma-perch__label">
                                <span className={`bomma-perch__dot bomma-perch__dot--${emotion}`} aria-hidden="true" />
                                <span>{isHovered ? 'Ask Bomma' : 'Bomma'}</span>
                            </span>
                        </div>
                    </button>
                </div>
            )}

            {isOpen && (
                <section
                    className="bomma-panel"
                    role="dialog"
                    aria-label="Bomma learning companion"
                >
                    <header className="bomma-hero">
                        <div className="bomma-hero__controls">
                            <button
                                type="button"
                                className="bomma-icon-btn"
                                onClick={() => setShowSettings((s) => !s)}
                                aria-label={showSettings ? 'Back to chat' : 'Companion preferences'}
                                title="Preferences"
                            >
                                <i className="fa-solid fa-sliders" aria-hidden="true"></i>
                            </button>
                            <button
                                type="button"
                                className="bomma-icon-btn"
                                onClick={minimizeCompanion}
                                aria-label="Minimize Bomma"
                                title="Minimize"
                            >
                                <i className="fa-solid fa-minus" aria-hidden="true"></i>
                            </button>
                            <button
                                type="button"
                                className="bomma-icon-btn"
                                onClick={minimizeCompanion}
                                aria-label="Close Bomma"
                                title="Close"
                            >
                                <i className="fa-solid fa-xmark" aria-hidden="true"></i>
                            </button>
                        </div>

                        <div className="bomma-hero__stage">
                            <BommaCharacter
                                emotion={emotion}
                                activity={activity}
                                size="lg"
                                animationsEnabled={preferences.animationsEnabled}
                                onClick={pokeBomma}
                                alt="Bomma — click to say hi!"
                            />
                            <div className="bomma-hero__info">
                                <div className="bomma-hero__title-row">
                                    <h2 className="bomma-hero__name">Bomma</h2>
                                    <span className="bomma-hero__mood" title={`State: ${emotion} / ${activity}`}>
                                        {activity === 'thinking' ? 'Thinking…' : emotionLabel}
                                    </span>
                                </div>
                                <p className="bomma-hero__context" title={context?.currentTopic || 'AWS CLF-C02'}>
                                    <i className="fa-solid fa-compass" aria-hidden="true"></i>
                                    <span>{context?.currentTopic || 'AWS CLF-C02'}</span>
                                    {typeof context?.learningProgress === 'number' && (
                                        <span className="bomma-hero__progress">
                                            · {context.learningProgress}%
                                        </span>
                                    )}
                                </p>
                            </div>
                        </div>
                    </header>

                    {showSettings ? (
                        <BommaSettings
                            preferences={preferences}
                            onUpdatePreferences={updatePreferences}
                            onClearHistory={conversation.clearHistory}
                            onBack={() => setShowSettings(false)}
                        />
                    ) : (
                        <BommaConversation
                            messages={conversation.messages}
                            isStreaming={conversation.isStreaming}
                            isDemoMode={conversation.isDemoMode}
                            error={conversation.error}
                            context={context}
                            onSend={conversation.sendMessage}
                            onAnswerQuiz={conversation.answerPopQuiz}
                            onCancel={conversation.cancelRequest}
                            onClearError={conversation.clearError}
                            onSelectQuickAction={handleQuickAction}
                        />
                    )}
                </section>
            )}
        </div>
    );
}
