import { useState } from 'react';
import { motion } from 'framer-motion';
import './VPCDiagram.css';

const STAGES = [
    {
        id: 'data',
        title: '1. Data Curation & Governance',
        type: 'Preparation',
        desc: 'Collect curated, representative, balanced data; audit label quality; discover/remove PII with Amazon Macie; prepare features in SageMaker Data Wrangler & Feature Store.',
        icon: 'fa-filter',
        color: 'var(--diagram-3)',
    },
    {
        id: 'adapt',
        title: '2. FM Customization Ladder',
        type: 'Prompt -> RAG -> Tune',
        desc: 'Start with lowest-cost Prompt Engineering & Caching, add RAG (Bedrock Knowledge Bases) for fresh facts, then Fine-Tuning / Distillation / Continued Pre-Training + RLHF only when needed.',
        icon: 'fa-sliders',
        color: 'var(--diagram-2)',
    },
    {
        id: 'eval',
        title: '3. Model Evaluation & Clarify',
        type: 'Quality & Fairness',
        desc: 'Benchmark using ROUGE (summarization), BLEU (translation), BERTScore, LLM-as-a-judge (Bedrock Model Evaluation), SageMaker Clarify bias detection, and Human-in-the-loop review.',
        icon: 'fa-clipboard-check',
        color: 'var(--diagram-4)',
    },
    {
        id: 'monitor',
        title: '4. Deployment & MLOps Monitor',
        type: 'Production Loop',
        desc: 'Serve via On-Demand tokens, Provisioned Throughput, or Batch Inference; detect data/concept drift with SageMaker Model Monitor and trigger automated retraining.',
        icon: 'fa-heart-pulse',
        color: 'var(--diagram-1)',
    },
] as const;

export default function DiagramGenAILifecycle() {
    const [activeId, setActiveId] = useState<string>(STAGES[0].id);
    const active = STAGES.find((s) => s.id === activeId) ?? STAGES[0];

    return (
        <div className="ai-diagram-card">
            <div className="ai-diagram-card__head">
                <span className="ai-diagram-card__title">
                    <i className="fa-solid fa-rotate" style={{ color: 'var(--diagram-2)' }} aria-hidden="true"></i>
                    FM Customization &amp; MLOps Lifecycle
                </span>
                <span className="ai-diagram-card__hint">Select or hover a stage to inspect AWS tools &amp; cost tradeoffs</span>
            </div>

            <div className="vpc-canvas">
                <div className="aws-resource vpc-boundary" style={{ borderColor: 'var(--diagram-2)' }}>
                    <span className="label"><i className="fa-solid fa-rotate" aria-hidden="true"></i> End-to-End AI / GenAI Lifecycle</span>
                    <div className="components-row" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
                        {STAGES.map((stage, idx) => (
                            <div key={stage.id} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                <motion.button
                                    type="button"
                                    className="aws-resource component"
                                    style={{
                                        borderColor: active.id === stage.id ? stage.color : 'var(--border-default)',
                                        background: active.id === stage.id ? 'var(--surface-1)' : 'var(--surface-2)',
                                    }}
                                    whileHover={{ scale: 1.03 }}
                                    onMouseEnter={() => setActiveId(stage.id)}
                                    onClick={() => setActiveId(stage.id)}
                                    aria-pressed={active.id === stage.id}
                                >
                                    <i className={`fa-solid ${stage.icon} component-icon`} style={{ color: stage.color }} aria-hidden="true"></i>
                                    <span>{stage.title}</span>
                                </motion.button>
                                {idx < STAGES.length - 1 && (
                                    <span className="arrow-connector" aria-hidden="true">
                                        <i className="fa-solid fa-arrow-right"></i>
                                    </span>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            <div className="ai-diagram-detail" style={{ borderLeftColor: active.color }}>
                <h4 style={{ color: active.color }}>
                    <i className={`fa-solid ${active.icon}`} aria-hidden="true"></i>
                    {active.title}
                </h4>
                <span className="mode-badge">{active.type}</span>
                <p>{active.desc}</p>
            </div>
        </div>
    );
}
