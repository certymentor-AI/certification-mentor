export type BommaEmotion = typeof BOMMA_EMOTIONS[number];
export type BommaActivity = typeof BOMMA_ACTIVITIES[number];
export interface BommaAction {
    id?: string;
    label: string;
    prompt?: string;
    kind?: string;
    to?: string;
}
export interface BommaLearningContext {
    route?: string;
    pageType?: string;
    certificationId?: string;
    certificationName?: string;
    courseId?: string;
    moduleId?: string;
    lessonId?: string;
    domainNumber?: number;
    lessonTitle?: string;
    currentTopic?: string;
    learningProgress?: number;
    quizPerformance?: { attempted: number; correct: number };
    isAssessmentActive?: boolean;
    isModuleCompleted?: boolean;
}
export interface BommaPreferences {
    hidden: boolean;
    proactiveEnabled: boolean;
    animationsEnabled: boolean;
    soundEnabled: boolean;
}
export interface BommaResponse {
    message: string;
    emotion?: string;
    suggestedActions?: BommaAction[];
    isDemo?: boolean;
}
export interface Message {
    id: number;
    content: string;
    role: string;
    suggestedActions?: BommaAction[];
    quiz?: NonNullable<ReturnType<typeof import('../services/BommaQuizService').pickPopQuizQuestion>>;
    isDemo?: boolean;
    quizState?: { selectedOptionId: string; isCorrect: boolean } | null;
}
export interface EventPayload {
    emotionOverride?: string;
    activityOverride?: string;
    force?: boolean;
    topicName?: string;
    streak?: number;
    wokeUp?: boolean;
    [key: string]: unknown;
}
export type Bubble = { text: string; id: number };
export type Timer = ReturnType<typeof setTimeout>;
export interface Clock {
    now?: () => number;
    setTimer?: (callback: () => void, ms: number) => Timer;
    clearTimer?: (id: Timer) => void;
}

export const BOMMA_EMOTIONS = Object.freeze([
    'neutral',
    'laughing',
    'confused',
    'active',
    'sleepy',
] as const);

export const BOMMA_ACTIVITIES = Object.freeze([
    'idle',
    'listening',
    'thinking',
    'responding',
    'celebrating',
    'resting',
] as const);

export const BOMMA_EVENTS = Object.freeze({
    OPENED: 'bomma.opened',
    CLOSED: 'bomma.closed',
    CLICKED: 'bomma.clicked',
    LESSON_STARTED: 'learning.lesson.started',
    LESSON_COMPLETED: 'learning.lesson.completed',
    QUIZ_CORRECT: 'learning.quiz.correct',
    QUIZ_INCORRECT: 'learning.quiz.incorrect',
    MODULE_COMPLETED: 'learning.module.completed',
    USER_INACTIVE: 'user.inactive',
    USER_ACTIVE: 'user.active',
    QUESTION_SUBMITTED: 'bomma.question.submitted',
    AI_PROCESSING: 'bomma.ai.processing',
    AI_RESPONDED: 'bomma.ai.responded',
    CONVERSATION_HUMOROUS: 'bomma.conversation.humorous',
    QUESTION_AMBIGUOUS: 'bomma.question.ambiguous',
    STUDENT_GREETED: 'bomma.student.greeted',
    CONVERSATION_SETTLED: 'bomma.conversation.settled',
});
