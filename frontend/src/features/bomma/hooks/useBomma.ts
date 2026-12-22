import { useState, useEffect, useRef, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { EmotionEngine } from '../engine/EmotionEngine';
import { BehaviourEngine } from '../engine/BehaviourEngine';
import { bommaEvents } from '../engine/EventRegistry';
import { preloadBommaAssets } from '../assets/index';
import {
    loadBommaPreferences,
    saveBommaPreferences,
} from '../state/BommaStore';
import { playBommaSound } from '../services/BommaSoundService';
import { buildQuestionExplanationPrompt } from '../../../lib/aiKnowledge';
import { loadEconomy, getReadinessTier } from '../../../lib/economy';
import { BOMMA_EVENTS } from '../types/index';
import { useBommaEmotion } from './useBommaEmotion';
import { useLearningContext } from './useLearningContext';
import { useBommaConversation } from './useBommaConversation';

/**
 * Top-level orchestrator hook for the Bomma Companion.
 */
export function useBomma() {
    const location = useLocation();
    const [isOpen, setIsOpen] = useState(false);
    const [showSettings, setShowSettings] = useState(false);
    const [isHovered, setIsHovered] = useState(false);
    const [preferences, setPreferences] = useState(() => loadBommaPreferences());
    const [speechBubble, setSpeechBubble] = useState<import('../types').Bubble | null>(null);

    const isTimedAssessment = location.pathname.startsWith('/practice-questions')
        && location.search.includes('mode=timed');

    const context = useLearningContext(isTimedAssessment);

    // Stable engine instances
    const [emotionEngine] = useState(() => new EmotionEngine());
    const [behaviourEngine] = useState(() => new BehaviourEngine({
        emotionEngine,
        onSpeechBubble: setSpeechBubble,
    }));

    const { emotion, activity } = useBommaEmotion(emotionEngine);

    const conversation = useBommaConversation({
        context,
        emotionEngine,
        behaviourEngine,
        soundEnabled: preferences.soundEnabled,
    });

    // Preload all 5 WebP assets once on mount
    useEffect(() => {
        preloadBommaAssets();
    }, []);

    // Friendly initial welcome bubble on first arrival (respects proactive setting & exam mode)
    const welcomedRef = useRef(false);
    useEffect(() => {
        if (welcomedRef.current || preferences.hidden || !preferences.proactiveEnabled || isTimedAssessment) {
            return undefined;
        }
        const timer = setTimeout(() => {
            if (welcomedRef.current) return;
            welcomedRef.current = true;
            const topicHint = context?.currentTopic
                ? `Exploring ${context.currentTopic}? Click me anytime!`
                : 'Hi! Ready to study AWS CLF-C02 together?';
            behaviourEngine.showSpeechBubble(topicHint, { bypassCooldown: true });
        }, 1600);
        return () => clearTimeout(timer);
    }, [behaviourEngine, preferences.hidden, preferences.proactiveEnabled, isTimedAssessment, context?.currentTopic]);

    // Periodic gentle idle liveliness so Bomma feels alive while docked
    useEffect(() => {
        if (preferences.hidden || !preferences.animationsEnabled || isOpen) return undefined;
        const interval = setInterval(() => {
            const current = emotionEngine.getState();
            if (current.emotion === 'neutral' && current.activity === 'idle') {
                emotionEngine.transition({
                    emotion: 'active',
                    activity: 'idle',
                    priority: 2,
                    eventName: 'bomma.idle_perk',
                });
            }
        }, 14000);
        return () => clearInterval(interval);
    }, [emotionEngine, preferences.hidden, preferences.animationsEnabled, isOpen]);

    // Sync preferences to BehaviourEngine
    useEffect(() => {
        behaviourEngine.setProactiveEnabled(preferences.proactiveEnabled);
    }, [behaviourEngine, preferences.proactiveEnabled]);

    useEffect(() => {
        behaviourEngine.setAssessmentActive(isTimedAssessment);
    }, [behaviourEngine, isTimedAssessment]);

    // Sync preference changes from other components (e.g. Navbar restore button)
    useEffect(() => {
        const onPrefEvent = (e: Event) => {
            if (!(e instanceof CustomEvent)) return;
            if (e?.detail) setPreferences(e.detail);
        };
        window.addEventListener('bomma:preferences', onPrefEvent);
        return () => window.removeEventListener('bomma:preferences', onPrefEvent);
    }, []);

    // Activate on mount and dispose engines on unmount (StrictMode-safe)
    useEffect(() => {
        emotionEngine.activate();
        behaviourEngine.start();
        return () => {
            behaviourEngine.dispose();
            emotionEngine.dispose();
        };
    }, [behaviourEngine, emotionEngine]);

    // Celebrate CloudCredits Readiness Tier upgrades & Streak milestones
    const economySnapshotRef = useRef<{ tier: string; streak: number } | null>(null);
    useEffect(() => {
        const init = loadEconomy();
        economySnapshotRef.current = {
            streak: init.streak?.current || 0,
            tier: getReadinessTier(init.lifetimeEarned || 0).name,
        };

        const onEconomy = (e: Event) => {
            if (!(e instanceof CustomEvent)) return;
            const state = e?.detail || loadEconomy();
            const nextStreak = state.streak?.current || 0;
            const nextTier = getReadinessTier(state.lifetimeEarned || 0).name;
            const prev = economySnapshotRef.current;
            const soundOn = loadBommaPreferences().soundEnabled;

            if (prev && nextTier !== prev.tier) {
                behaviourEngine.handleEvent(BOMMA_EVENTS.MODULE_COMPLETED);
                behaviourEngine.showSpeechBubble(`Tier up! You reached ${nextTier}!`, { bypassCooldown: true });
                playBommaSound('celebrate', soundOn);
            } else if (prev && nextStreak > prev.streak) {
                behaviourEngine.handleEvent(BOMMA_EVENTS.QUIZ_CORRECT);
                behaviourEngine.showSpeechBubble(`${nextStreak}-day study streak! Keep going!`);
                playBommaSound('celebrate', soundOn);
            }
            economySnapshotRef.current = { streak: nextStreak, tier: nextTier };
        };

        window.addEventListener('certmentor:economy', onEconomy);
        return () => window.removeEventListener('certmentor:economy', onEconomy);
    }, [behaviourEngine]);

    // Track user activity for sleepy/wake-up behaviour
    useEffect(() => {
        if (preferences.hidden) return undefined;
        let lastPing = 0;
        const onActivity = () => {
            const now = Date.now();
            if (now - lastPing < 2000) return;
            lastPing = now;
            behaviourEngine.recordUserActivity();
        };

        window.addEventListener('pointerdown', onActivity, { passive: true });
        window.addEventListener('keydown', onActivity, { passive: true });
        window.addEventListener('scroll', onActivity, { passive: true });
        return () => {
            window.removeEventListener('pointerdown', onActivity);
            window.removeEventListener('keydown', onActivity);
            window.removeEventListener('scroll', onActivity);
        };
    }, [behaviourEngine, preferences.hidden]);

    // Subscribe to internal EventRegistry + DOM CustomEvent('bomma:event')
    useEffect(() => {
        const handleWithSound = (eventName: string, payload: import('../types').EventPayload) => {
            behaviourEngine.handleEvent(eventName, payload);
            if (!loadBommaPreferences().soundEnabled) return;
            if (eventName === BOMMA_EVENTS.QUIZ_CORRECT || eventName === BOMMA_EVENTS.MODULE_COMPLETED || eventName === BOMMA_EVENTS.LESSON_COMPLETED) {
                playBommaSound('celebrate', true);
            } else if (eventName === BOMMA_EVENTS.AI_RESPONDED) {
                playBommaSound('respond', true);
            } else if (eventName === BOMMA_EVENTS.QUESTION_AMBIGUOUS) {
                playBommaSound('confused', true);
            }
        };

        const unsubRegistry = bommaEvents.onAny(handleWithSound);

        const onDomEvent = (e: Event) => {
            if (!(e instanceof CustomEvent)) return;
            const { eventName, payload } = e?.detail || {};
            if (eventName) {
                handleWithSound(eventName, payload);
            }
        };
        window.addEventListener('bomma:event', onDomEvent);

        return () => {
            unsubRegistry();
            window.removeEventListener('bomma:event', onDomEvent);
        };
    }, [behaviourEngine]);

    // Bridge existing `cloudmentor:explain` events from TopicLesson and PracticeQuestions
    const sendRef = useRef(conversation.sendMessage);
    useEffect(() => {
        sendRef.current = conversation.sendMessage;
    }, [conversation.sendMessage]);

    useEffect(() => {
        const onExplain = (event: Event) => {
            if (!(event instanceof CustomEvent)) return;
            const detail = event?.detail;
            if (!detail?.question) return;
            // If hidden, restore Bomma so the student's explicit "Ask AI" click works
            setPreferences((prev) => {
                if (!prev.hidden) return prev;
                return saveBommaPreferences({ ...prev, hidden: false });
            });
            setIsOpen(true);
            setShowSettings(false);
            behaviourEngine.dismissSpeechBubble();
            const prompt = buildQuestionExplanationPrompt(detail);
            sendRef.current(prompt);
        };
        window.addEventListener('cloudmentor:explain', onExplain);
        return () => window.removeEventListener('cloudmentor:explain', onExplain);
    }, [behaviourEngine]);

    const openCompanion = useCallback(() => {
        setIsOpen(true);
        setShowSettings(false);
        behaviourEngine.dismissSpeechBubble();
        behaviourEngine.handleEvent(BOMMA_EVENTS.OPENED);
        playBommaSound('open', loadBommaPreferences().soundEnabled);
    }, [behaviourEngine]);

    const minimizeCompanion = useCallback(() => {
        setIsOpen(false);
        setShowSettings(false);
        behaviourEngine.handleEvent(BOMMA_EVENTS.CLOSED);
    }, [behaviourEngine]);

    const updatePreferences = useCallback((patch: Partial<typeof preferences>) => {
        const next = saveBommaPreferences({ ...loadBommaPreferences(), ...patch });
        setPreferences(next);
        if (patch.soundEnabled === true) {
            playBommaSound('toggle', true);
        }
        if (next.hidden) {
            setIsOpen(false);
            setShowSettings(false);
        }
    }, []);

    const dismissBubble = useCallback(() => {
        behaviourEngine.dismissSpeechBubble();
    }, [behaviourEngine]);

    const handleHoverStart = useCallback(() => {
        setIsHovered(true);
        behaviourEngine.recordUserActivity();
        const current = emotionEngine.getState();
        if (current.emotion === 'neutral' || current.emotion === 'sleepy') {
            emotionEngine.transition({
                emotion: 'active',
                activity: 'listening',
                priority: 3,
                eventName: 'bomma.hovered',
            });
        }
    }, [behaviourEngine, emotionEngine]);

    const handleHoverEnd = useCallback(() => {
        setIsHovered(false);
    }, []);

    const pokeBomma = useCallback(() => {
        behaviourEngine.recordUserActivity();
        emotionEngine.transition({
            emotion: 'laughing',
            activity: 'celebrating',
            priority: 5,
            eventName: 'bomma.poked',
            force: true,
        });
        playBommaSound('celebrate', loadBommaPreferences().soundEnabled);
    }, [behaviourEngine, emotionEngine]);

    return {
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
    };
}
