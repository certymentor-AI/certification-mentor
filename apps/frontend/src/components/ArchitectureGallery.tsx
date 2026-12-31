import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { DEFAULT_CERTIFICATION_ID, type CertificationId } from '../lib/certifications';
import VPCDiagram from './VPCDiagram';
import ServerlessDiagram from './ServerlessDiagram';
import DiagramHA from './DiagramHA';
import DiagramDecoupled from './DiagramDecoupled';
import DiagramAnalytics from './DiagramAnalytics';
import DiagramContainers from './DiagramContainers';
import DiagramMLTaxonomy from './DiagramMLTaxonomy';
import DiagramGenAILifecycle from './DiagramGenAILifecycle';
import DiagramRAG from './DiagramRAG';
import DiagramBedrock from './DiagramBedrock';
import DiagramAISecurity from './DiagramAISecurity';

const CLF_TABS = [
    { id: 'vpc', label: 'VPC Baseline', icon: 'fa-network-wired' },
    { id: 'ha', label: 'Highly Available 3-Tier', icon: 'fa-layer-group' },
    { id: 'serverless', label: 'Serverless Core', icon: 'fa-bolt' },
    { id: 'decoupled', label: 'Decoupled (SQS)', icon: 'fa-cubes' },
    { id: 'containers', label: 'Microservices', icon: 'fa-box' },
    { id: 'analytics', label: 'Data Lake Pipeline', icon: 'fa-water' },
] as const;

const AIF_TABS = [
    { id: 'ml-taxonomy', label: 'ML Taxonomy', icon: 'fa-brain' },
    { id: 'lifecycle', label: 'GenAI & ML Lifecycle', icon: 'fa-arrows-spin' },
    { id: 'rag', label: 'RAG & Vector Pipeline', icon: 'fa-diagram-project' },
    { id: 'bedrock', label: 'Amazon Bedrock', icon: 'fa-wand-magic-sparkles' },
    { id: 'ai-security', label: 'AI Security & Guardrails', icon: 'fa-shield-halved' },
] as const;

export default function ArchitectureGallery({ certId = DEFAULT_CERTIFICATION_ID }: { certId?: CertificationId | string }) {
    const isAif = certId === 'aif-c01';
    const tabs = isAif ? AIF_TABS : CLF_TABS;
    const defaultTab = tabs[0].id;
    const [selectedTab, setSelectedTab] = useState<string>(defaultTab);
    const activeTab = tabs.some((t) => t.id === selectedTab) ? selectedTab : defaultTab;

    const renderDiagram = () => {
        switch (activeTab) {
            case 'vpc': return <VPCDiagram />;
            case 'ha': return <DiagramHA />;
            case 'serverless': return <ServerlessDiagram />;
            case 'decoupled': return <DiagramDecoupled />;
            case 'containers': return <DiagramContainers />;
            case 'analytics': return <DiagramAnalytics />;
            case 'ml-taxonomy': return <DiagramMLTaxonomy />;
            case 'lifecycle': return <DiagramGenAILifecycle />;
            case 'rag': return <DiagramRAG />;
            case 'bedrock': return <DiagramBedrock />;
            case 'ai-security': return <DiagramAISecurity />;
            default: return isAif ? <DiagramMLTaxonomy /> : <VPCDiagram />;
        }
    };

    return (
        <div style={{ marginTop: '2rem' }}>
            <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap', justifyContent: 'center', marginBottom: '2.5rem', maxWidth: '1000px', margin: '0 auto 2.5rem' }}>
                {tabs.map((t) => (
                    <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTab(t.id)}
                        className={`btn ${activeTab === t.id ? 'btn--primary' : 'btn--secondary'}`}
                        aria-pressed={activeTab === t.id}
                    >
                        <i className={`fa-solid ${t.icon}`} aria-hidden="true"></i>
                        {t.label}
                    </button>
                ))}
            </div>

            <div style={{ minHeight: '600px', position: 'relative' }}>
                <AnimatePresence mode="wait">
                    <motion.div
                        key={activeTab}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -20 }}
                        transition={{ duration: 0.3 }}
                    >
                        {renderDiagram()}
                    </motion.div>
                </AnimatePresence>
            </div>
        </div>
    );
}
