import { useState } from 'react';
import './VPCDiagram.css';

const STEPS = [
    {
        id: 'query',
        title: '1. User Query',
        type: 'Input',
        desc: 'The user submits a natural-language question requiring private, proprietary, or up-to-date company knowledge.',
        icon: 'fa-message',
        color: 'var(--diagram-2)',
    },
    {
        id: 'embed',
        title: '2. Embedding Model',
        type: 'Vectorization',
        desc: 'Converts the query text into a dense numerical vector (e.g., Amazon Titan Embeddings or Cohere Embed) matching the embedding model used to index documents.',
        icon: 'fa-vector-square',
        color: 'var(--diagram-4)',
    },
    {
        id: 'vectordb',
        title: '3. Vector DB',
        type: 'Semantic Search',
        desc: 'Performs similarity search across stored document embeddings in Amazon OpenSearch Service, Aurora / RDS for PostgreSQL (pgvector), Neptune (GraphRAG), or DocumentDB.',
        icon: 'fa-database',
        color: 'var(--diagram-3)',
    },
    {
        id: 'context',
        title: '4. Retrieved Contexts',
        type: 'Prompt Augmentation',
        desc: 'Top-k matching chunks are merged with the original user query inside the LLM context window (managed automatically by Amazon Bedrock Knowledge Bases).',
        icon: 'fa-layer-group',
        color: 'var(--diagram-1)',
    },
    {
        id: 'llm',
        title: '5. LLM + Guardrails',
        type: 'Amazon Bedrock',
        desc: 'The Foundation Model synthesizes an answer grounded in the retrieved passages, optionally verified by Bedrock Guardrails Contextual Grounding checks.',
        icon: 'fa-microchip',
        color: 'var(--diagram-2)',
    },
    {
        id: 'response',
        title: '6. Grounded Response',
        type: 'Output & Citations',
        desc: 'Returns an accurate, cited answer backed by enterprise documents without retraining or modifying model weights.',
        icon: 'fa-circle-check',
        color: 'var(--diagram-3)',
    },
] as const;

export default function DiagramRAG() {
    const [activeId, setActiveId] = useState<string>(STEPS[0].id);
    const active = STEPS.find((s) => s.id === activeId) ?? STEPS[0];

    return (
        <div className="ai-diagram-card">
            <div className="ai-diagram-card__head">
                <span className="ai-diagram-card__title">
                    <i className="fa-solid fa-magnifying-glass" style={{ color: 'var(--diagram-2)' }} aria-hidden="true"></i>
                    Retrieval-Augmented Generation (RAG) Pipeline
                </span>
                <span className="ai-diagram-card__hint">Select or hover any step below to inspect the flow</span>
            </div>

            <div className="ai-diagram-visual">
                <img
                    src="/diagrams/rag-pipeline.jpg"
                    alt="RAG Pipeline diagram: 1. Query -> 2. Embedding model -> 3. Vector DB -> 4. Retrieved contexts combined with Query -> LLM -> 5. Response"
                />
            </div>

            <div className="ai-diagram-grid" role="group" aria-label="RAG pipeline stages">
                {STEPS.map((step) => (
                    <button
                        key={step.id}
                        type="button"
                        className={`ai-diagram-node ${active.id === step.id ? 'is-active' : ''}`}
                        style={{ borderLeftColor: step.color }}
                        onMouseEnter={() => setActiveId(step.id)}
                        onClick={() => setActiveId(step.id)}
                        aria-pressed={active.id === step.id}
                    >
                        <i className={`fa-solid ${step.icon}`} style={{ color: step.color }} aria-hidden="true"></i>
                        <span>{step.title}</span>
                    </button>
                ))}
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
