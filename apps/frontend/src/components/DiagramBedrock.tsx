import { useState } from 'react';
import './VPCDiagram.css';

const COMPONENTS = [
    {
        id: 'fms',
        title: 'Foundational Models (FMs)',
        type: 'Unified Multi-Provider API',
        desc: 'Access Amazon Nova / Titan, Anthropic Claude, Meta Llama, Mistral AI, Cohere, AI21 Labs, and Stability AI through one serverless API.',
        icon: 'fa-cubes',
        color: 'var(--diagram-1)',
    },
    {
        id: 'platform',
        title: 'AWS Bedrock Platform',
        type: 'Serverless Managed Service',
        desc: 'Provides Knowledge Bases (RAG), Agents & AgentCore, Guardrails, Model Evaluation, Prompt Management, and Fine-Tuning / Distillation with zero GPU management.',
        icon: 'fa-brain',
        color: 'var(--diagram-2)',
    },
    {
        id: 'apps',
        title: 'Enterprise Applications',
        type: 'Business Solutions',
        desc: 'Powers chatbots, content generation, data analytics copilots, and intelligent enterprise search workflows.',
        icon: 'fa-window-restore',
        color: 'var(--diagram-4)',
    },
    {
        id: 's3',
        title: 'Amazon S3',
        type: 'Data & Training Storage',
        desc: 'Stores private RAG source documents, fine-tuning datasets, and batch inference jobs encrypted with AWS KMS.',
        icon: 'fa-bucket',
        color: 'var(--diagram-3)',
    },
    {
        id: 'lambda',
        title: 'AWS Lambda',
        type: 'Agent Action Groups',
        desc: 'Executes serverless API integrations and business actions orchestrated by Amazon Bedrock Agents.',
        icon: 'fa-bolt',
        color: 'var(--diagram-1)',
    },
    {
        id: 'cloudwatch',
        title: 'Amazon CloudWatch & CloudTrail',
        type: 'Monitoring & Audit',
        desc: 'CloudWatch tracks token counts, invocation latency, and errors; CloudTrail logs who called Bedrock APIs for governance.',
        icon: 'fa-chart-area',
        color: 'var(--diagram-4)',
    },
    {
        id: 'iam',
        title: 'AWS IAM & PrivateLink',
        type: 'Security & Isolation',
        desc: 'IAM enforces least-privilege model invocation roles while AWS PrivateLink keeps VPC-to-Bedrock traffic off the public internet.',
        icon: 'fa-shield-halved',
        color: 'var(--diagram-3)',
    },
] as const;

export default function DiagramBedrock() {
    const [activeId, setActiveId] = useState<string>(COMPONENTS[0].id);
    const active = COMPONENTS.find((c) => c.id === activeId) ?? COMPONENTS[0];

    return (
        <div className="ai-diagram-card">
            <div className="ai-diagram-card__head">
                <span className="ai-diagram-card__title">
                    <i className="fa-solid fa-cubes" style={{ color: 'var(--diagram-1)' }} aria-hidden="true"></i>
                    AWS Bedrock Architecture Overview
                </span>
                <span className="ai-diagram-card__hint">Select or hover a component below to review its role</span>
            </div>

            <div className="ai-diagram-visual">
                <img
                    src="/diagrams/bedrock-architecture.jpg"
                    alt="AWS Bedrock Architecture Overview connecting Foundational Models (Anthropic Claude, AI21 Labs, Amazon Titan, Stability AI), AWS Bedrock Platform, Enterprise Applications (Chatbots, Content Generation, Data Analytics, Search Services), and AWS Services (S3, Lambda, CloudWatch, IAM)"
                />
            </div>

            <div className="ai-diagram-grid" role="group" aria-label="Amazon Bedrock components">
                {COMPONENTS.map((comp) => (
                    <button
                        key={comp.id}
                        type="button"
                        className={`ai-diagram-node ${active.id === comp.id ? 'is-active' : ''}`}
                        style={{ borderLeftColor: comp.color }}
                        onMouseEnter={() => setActiveId(comp.id)}
                        onClick={() => setActiveId(comp.id)}
                        aria-pressed={active.id === comp.id}
                    >
                        <i className={`fa-solid ${comp.icon}`} style={{ color: comp.color }} aria-hidden="true"></i>
                        <span>{comp.title}</span>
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
