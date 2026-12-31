import { useState } from 'react';
import './VPCDiagram.css';

const NODES = [
    {
        id: 'ml',
        title: 'Machine Learning',
        type: 'Core AI Paradigm',
        desc: 'Algorithms learn patterns from historical data instead of explicit hardcoded rules. ML is a subset of AI; Deep Learning is a subset of ML using multilayer neural networks.',
        icon: 'fa-brain',
        color: 'var(--diagram-1)',
    },
    {
        id: 'supervised',
        title: 'Supervised Learning',
        type: 'Labeled Data',
        desc: 'Trains on labeled input-output pairs. Split into Classification (discrete categories) and Regression (continuous numerical values).',
        icon: 'fa-tags',
        color: 'var(--diagram-2)',
    },
    {
        id: 'classification',
        title: 'Classification',
        type: 'Supervised Task',
        desc: 'Predicts discrete categories (e.g., Fraud vs. Legitimate, Spam vs. Inbox). Evaluated using Accuracy, Precision, Recall, F1 score, and AUC.',
        icon: 'fa-diagram-project',
        color: 'var(--diagram-2)',
    },
    {
        id: 'regression',
        title: 'Regression',
        type: 'Supervised Task',
        desc: 'Predicts continuous numerical values (e.g., house price, product demand forecast). Evaluated using MAE, MSE, RMSE, and R-squared.',
        icon: 'fa-chart-line',
        color: 'var(--diagram-2)',
    },
    {
        id: 'unsupervised',
        title: 'Unsupervised Learning',
        type: 'Unlabeled Data',
        desc: 'Discovers hidden patterns or natural groupings in unlabeled datasets without predefined target labels.',
        icon: 'fa-object-group',
        color: 'var(--diagram-3)',
    },
    {
        id: 'clustering',
        title: 'Clustering',
        type: 'Unsupervised Task',
        desc: 'Groups similar unlabeled data points together (e.g., customer segmentation via K-means).',
        icon: 'fa-circle-nodes',
        color: 'var(--diagram-3)',
    },
    {
        id: 'rl',
        title: 'Reinforcement Learning',
        type: 'Environment & Rewards',
        desc: 'A Model Agent takes actions in an Environment and receives state updates and reward/penalty feedback (e.g., robotics, RLHF alignment).',
        icon: 'fa-robot',
        color: 'var(--diagram-4)',
    },
] as const;

export default function DiagramMLTaxonomy() {
    const [activeId, setActiveId] = useState<string>(NODES[0].id);
    const active = NODES.find((n) => n.id === activeId) ?? NODES[0];

    return (
        <div className="ai-diagram-card">
            <div className="ai-diagram-card__head">
                <span className="ai-diagram-card__title">
                    <i className="fa-solid fa-brain" style={{ color: 'var(--diagram-1)' }} aria-hidden="true"></i>
                    Machine Learning Taxonomy (Supervised, Unsupervised &amp; Reinforcement Learning)
                </span>
                <span className="ai-diagram-card__hint">Select or hover a concept below for exam notes</span>
            </div>

            <div className="ai-diagram-visual">
                <img
                    src="/diagrams/ml-taxonomy.jpg"
                    alt="Machine Learning taxonomy diagram showing Supervised Learning (Classification and Regression), Unsupervised Learning (Clustering), and Reinforcement Learning (Environment, Action, Feedback, State, Model Agent)"
                />
            </div>

            <div className="ai-diagram-grid" role="group" aria-label="ML taxonomy concepts">
                {NODES.map((node) => (
                    <button
                        key={node.id}
                        type="button"
                        className={`ai-diagram-node ${active.id === node.id ? 'is-active' : ''}`}
                        style={{ borderLeftColor: node.color }}
                        onMouseEnter={() => setActiveId(node.id)}
                        onClick={() => setActiveId(node.id)}
                        aria-pressed={active.id === node.id}
                    >
                        <i className={`fa-solid ${node.icon}`} style={{ color: node.color }} aria-hidden="true"></i>
                        <span>{node.title}</span>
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
