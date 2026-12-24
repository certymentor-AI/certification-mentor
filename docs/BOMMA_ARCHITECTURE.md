# Project BOMMA — Architecture & Setup Guide

## Overview

Project BOMMA is an emotionally expressive, character-first AI learning companion integrated into the AWS Certified Cloud Practitioner (`CLF-C02`) study workspace (`apps/frontend/`).

Rather than acting as a generic support widget, Bomma maintains a deterministic emotional state, reacts to real learning milestones, adapts quick actions to the student's current route and progress, and connects to the existing local Ollama AI pipeline (with an explicit Demo Mode fallback when Ollama is offline).

---

## Directory Structure

```text
apps/frontend/src/features/bomma/
  assets/
    originals/          # Canonical high-resolution JPG reference assets
    *.webp              # Optimized 512x512 transparent WebP runtime assets
    index.ts            # Asset map, fallback resolver, and preloader
  config/
    behaviour.ts        # Inactivity, proactive cooldowns, and rate-limit constants
    emotions.ts         # Emotion priorities, durations, cooldowns, event mapping
    personality.ts      # Bomma system prompt and contextual quick actions
  engine/
    TransitionRules.ts  # Pure validation, priority, and cooldown rules
    EmotionEngine.ts    # Authoritative finite state + timer engine
    EventRegistry.ts    # Internal pub/sub bus + window('bomma:event') bridge
    BehaviourEngine.ts  # Inactivity/wake-up + proactive speech bubble controller
  services/
    BommaContextService.ts  # Route + manifest + progress -> BommaLearningContext
    BommaAIService.ts       # Ollama streaming client + explicit Demo Mode fallback
  state/
    BommaStore.ts       # LocalStorage persistence for preferences & conversation
  hooks/
    useBomma.ts
    useBommaEmotion.ts
    useBommaConversation.ts
    useLearningContext.ts
  components/
    BommaCompanion.tsx / .css
    BommaCharacter.tsx / .css
    BommaConversation.tsx
    BommaSpeechBubble.tsx / .css
    BommaQuickActions.tsx
    BommaSettings.tsx
  tests/
    EmotionEngine.test.ts
    BehaviourEngine.test.ts
    BommaContextService.test.ts
    BommaAIService.test.ts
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
   pnpm install --frozen-lockfile
   pnpm run dev
   ```
2. **Optional — Enable Live AI (Ollama)**:
   - Install [Ollama](https://ollama.com) and pull a model (e.g. `ollama pull llama3.2`).
   - Follow [local AI setup](../apps/frontend/README.md#local-ai-access) to authorize the same-origin `/api/ollama` route.
   - If Ollama is not running, Bomma automatically operates in **Demo Mode** (explicitly labelled in the UI) using grounded curriculum/progress data.

---

## Extension Points for Future Roadmap

- **Character Renderer (`BommaCharacter.tsx`)**: Static WebP rendering is isolated behind `emotion` and `activity` props; it can be swapped for a sprite sheet, Lottie/Rive rig, or Three.ts 3D model without modifying `EmotionEngine`, `BehaviourEngine`, or conversation hooks.
- **Audio / Voice (`BommaStore.ts` & `BommaSettings.tsx`)**: `soundEnabled` preference is persisted (default `false`) ready for future TTS, lip-sync, and sound effects.
- **AI Provider (`BommaAIService.ts`)**: `sendBommaMessage` uses a shared authenticated request helper. The Next.js route forwards only model discovery and chat requests to local Ollama.
