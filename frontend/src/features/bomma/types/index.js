/**
 * Project BOMMA — Core Types & Constants (JSDoc-typed for JS/React codebase)
 *
 * @typedef {'neutral' | 'laughing' | 'confused' | 'active' | 'sleepy'} BommaEmotion
 * @typedef {'idle' | 'listening' | 'thinking' | 'responding' | 'celebrating' | 'resting'} BommaActivity
 *
 * @typedef {Object} BommaAction
 * @property {string} id
 * @property {string} label
 * @property {string} prompt
 * @property {'prompt' | 'navigate' | 'hint' | 'review'} [kind]
 * @property {string} [to]
 *
 * @typedef {Object} BommaResponse
 * @property {string} message
 * @property {BommaEmotion} [emotion]
 * @property {BommaAction[]} [suggestedActions]
 * @property {boolean} [isDemo]
 *
 * @typedef {Object} BommaLearningContext
 * @property {string} route
 * @property {'dashboard' | 'curriculum' | 'lesson' | 'quiz' | 'flashcards' | 'cheatsheet' | 'completion'} pageType
 * @property {string} [certificationId]
 * @property {string} [certificationName]
 * @property {string} [courseId]
 * @property {string} [moduleId]
 * @property {string} [lessonId]
 * @property {string} [lessonTitle]
 * @property {string} [currentTopic]
 * @property {number} [learningProgress]
 * @property {{ attempted: number, correct: number }} [quizPerformance]
 * @property {boolean} [isAssessmentActive]
 * @property {boolean} [isModuleCompleted]
 *
 * @typedef {Object} BommaPreferences
 * @property {boolean} hidden
 * @property {boolean} proactiveEnabled
 * @property {boolean} animationsEnabled
 * @property {boolean} soundEnabled
 */

export const BOMMA_EMOTIONS = Object.freeze([
    'neutral',
    'laughing',
    'confused',
    'active',
    'sleepy',
]);

export const BOMMA_ACTIVITIES = Object.freeze([
    'idle',
    'listening',
    'thinking',
    'responding',
    'celebrating',
    'resting',
]);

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
