# Project BOMMA — Architecture & Setup Guide

## Overview

Project BOMMA is an emotionally expressive, character-first AI learning companion integrated into the AWS Certified Cloud Practitioner (`CLF-C02`) study workspace (`frontend/`).

Rather than acting as a generic support widget, Bomma maintains a deterministic emotional state, reacts to real learning milestones, adapts quick actions to the student's current route and progress, and connects to the existing local Ollama AI pipeline (with an explicit Demo Mode fallback when Ollama is offline).

---

## Directory Structure

```text
frontend/src/features/bomma/
  assets/
    originals/          # Canonical high-resolution JPG reference assets
    *.webp              # Optimized 512x512 transparent WebP runtime assets
    index.js            # Asset map, fallback resolver, and preloader
  config/
    behaviour.js        # Inactivity, proactive cooldowns, and rate-limit constants
    emotions.js         # Emotion priorities, durations, cooldowns, event mapping
    personality.js      # Bomma system prompt and contextual quick actions
  engine/
    TransitionRules.js  # Pure validation, priority, and cooldown rules
    EmotionEngine.js    # Authoritative finite state + timer engine
    EventRegistry.js    # Internal pub/sub bus + window('bomma:event') bridge
    BehaviourEngine.js  # Inactivity/wake-up + proactive speech bubble controller
  services/
    BommaContextService.js  # Route + manifest + progress -> BommaLearningContext
    BommaAIService.js       # Ollama streaming client + explicit Demo Mode fallback
  state/
    BommaStore.js       # LocalStorage persistence for preferences & conversation
  hooks/
    useBomma.js
    useBommaEmotion.js
    useBommaConversation.js
    useLearningContext.js
  components/
    BommaCompanion.jsx / .css
    BommaCharacter.jsx / .css
    BommaConversation.jsx
    BommaSpeechBubble.jsx / .css
    BommaQuickActions.jsx
    BommaSettings.jsx
  tests/
    EmotionEngine.test.js
    BehaviourEngine.test.js
    BommaContextService.test.js
    BommaAIService.test.js
```

---

## State Model & Event Flow

### Separation of Emotion & Activity

- **`BommaEmotion`**: `'neutral' | 'laughing' | 'confused' | 'active' | 'sleepy'`
- **`BommaActivity`**: `'idle' | 'listening' | 'thinking' | 'responding' | 'celebrating' | 'resting'`

`EmotionEngine` keeps these independent (e.g., Bomma can be `neutral` while `thinking`, or `active` while `listening`).

### Event Flow

```text
Learning Page / User Action
  │
  ├─► emitBommaEvent(eventName, payload)
  │     └─► EventRegistry ─► BehaviourEngine
  │                            ├─► EmotionEngine.handleEvent()
  │                            │     └─► TransitionRules (priority, cooldown, gap)
  │                            │           └─► auto-settle timer -> neutral
  │                            └─► Proactive SpeechBubble (respects cooldown & exam mode)
  │
  └─► User Message / Quick Action
        └─► BommaAIService.sendBommaMessage()
              ├─► Ollama streaming (http://localhost:11434) OR Demo Mode
              └─► parseBommaResponse() -> EmotionEngine.applyAISuggestion()
```

### Assessment Integrity

- When the learner is in timed exam mode (`/practice-questions?mode=timed`), `isAssessmentActive` is `true`:
  - Proactive speech bubbles are suppressed so Bomma never interrupts focus.
  - `BommaContextService` injects an explicit integrity rule instructing the AI not to reveal direct answer letters.
  - Demo Mode also enforces this rule.

---

## Configuration & Running Locally

No API keys or paid external services are required.

1. **Install & run the frontend**:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
2. **Optional — Enable Live AI (Ollama)**:
   - Install [Ollama](https://ollama.com) and pull a model (e.g. `ollama pull llama3.2`).
   - Ensure Ollama is running on `http://localhost:11434`.
   - If Ollama is not running, Bomma automatically operates in **Demo Mode** (explicitly labelled in the UI) using grounded curriculum/progress data.

---

## Extension Points for Future Roadmap

- **Character Renderer (`BommaCharacter.jsx`)**: Static WebP rendering is isolated behind `emotion` and `activity` props; it can be swapped for a sprite sheet, Lottie/Rive rig, or Three.js 3D model without modifying `EmotionEngine`, `BehaviourEngine`, or conversation hooks.
- **Audio / Voice (`BommaStore.js` & `BommaSettings.jsx`)**: `soundEnabled` preference is persisted (default `false`) ready for future TTS, lip-sync, and sound effects.
- **AI Provider (`BommaAIService.js`)**: `sendBommaMessage` accepts an injectable `checkProvider` and `fetchImpl`, making it straightforward to swap Ollama for a backend proxy endpoint when authentication/cloud AI is added.
