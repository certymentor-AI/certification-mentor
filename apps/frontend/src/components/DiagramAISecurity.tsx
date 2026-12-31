import { useState } from 'react';
import { motion } from 'framer-motion';
import './VPCDiagram.css';

const LAYERS = [
    {
        id: 'guardrails',
        title: 'Amazon Bedrock Guardrails',
        type: 'Responsible AI & Prompt Defense',
        desc: 'Blocks prompt injection and jailbreak attempts, redacts sensitive PII, filters toxic/hateful content, enforces denied topics, and checks RAG contextual grounding.',
        icon: 'fa-shield',
        color: 'var(--diagram-1)',
    },
    {
        id: 'privatelink',
        title: 'AWS PrivateLink & KMS',
        type: 'Network & Encryption',
        desc: 'PrivateLink keeps VPC-to-Bedrock/SageMaker inference traffic off the public internet; KMS customer-managed keys encrypt S3, vector DBs, and custom models at rest while TLS protects transit.',
        icon: 'fa-lock',
        color: 'var(--diagram-2)',
    },
    {
        id: 'iam',
        title: 'IAM, Secrets Manager & AgentCore',
        type: 'Identity & Policy',
        desc: 'Least-privilege IAM roles restrict model invocation and S3 bucket access; Secrets Manager rotates external API credentials; AgentCore Identity & Policy constrain agent actions.',
        icon: 'fa-user-shield',
        color: 'var(--diagram-3)',
    },
    {
        id: 'governance',
        title: 'CloudTrail, Config, Artifact & Model Cards',
        type: 'Governance, Audit & Transparency',
        desc: 'CloudTrail audits API calls, AWS Config enforces compliance rules, Artifact supplies SOC/ISO reports, Inspector scans containers, and SageMaker Model Cards + A2I support transparency & human review.',
        icon: 'fa-file-shield',
        color: 'var(--diagram-4)',
    },
] as const;

export default function DiagramAISecurity() {
    const [activeId, setActiveId] = useState<string>(LAYERS[0].id);
    const active = LAYERS.find((l) => l.id === activeId) ?? LAYERS[0];

    return (
        <div className="ai-diagram-card">
            <div className="ai-diagram-card__head">
                <span className="ai-diagram-card__title">
                    <i className="fa-solid fa-shield-halved" style={{ color: 'var(--diagram-3)' }} aria-hidden="true"></i>
                    AI Security, Responsible AI &amp; Governance Stack
                </span>
                <span className="ai-diagram-card__hint">Select or hover a security layer to inspect AWS controls</span>
            </div>

            <div className="vpc-canvas">
                <div className="aws-resource vpc-boundary" style={{ borderColor: 'var(--diagram-3)' }}>
                    <span className="label"><i className="fa-solid fa-lock" aria-hidden="true"></i> Defense-in-Depth for AI Workloads</span>
                    <div className="subnets-container" style={{ flexWrap: 'wrap' }}>
                        {LAYERS.map((layer) => (
                            <motion.button
                                key={layer.id}
                                type="button"
                                className="aws-resource component"
                                style={{
                                    flex: '1 1 180px',
                                    borderColor: active.id === layer.id ? layer.color : 'var(--border-default)',
                                    background: active.id === layer.id ? 'var(--surface-1)' : 'var(--surface-2)',
                                }}
                                whileHover={{ scale: 1.02 }}
                                onMouseEnter={() => setActiveId(layer.id)}
                                onClick={() => setActiveId(layer.id)}
                                aria-pressed={active.id === layer.id}
                            >
                                <i className={`fa-solid ${layer.icon} component-icon`} style={{ color: layer.color }} aria-hidden="true"></i>
                                <span>{layer.title}</span>
                            </motion.button>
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
