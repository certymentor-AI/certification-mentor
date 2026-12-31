import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectDirectory = path.resolve(scriptDirectory, '../..');

const CERTIFICATES = {
    'clf-c02': {
        id: 'clf-c02',
        label: 'AWS Certified Cloud Practitioner (CLF-C02)',
        dataDir: path.join(projectDirectory, 'apps', 'frontend', 'src', 'data', 'aws', 'clf-c02'),
        reportDir: scriptDirectory,
        sourcePath: path.join(scriptDirectory, 'questionsData.mjs'),
        reviewReportPath: path.join(scriptDirectory, 'question-review-report.json'),
        verificationReportPath: path.join(scriptDirectory, 'factual-verification-report.json'),
        verificationReportMarkdownPath: path.join(scriptDirectory, 'factual-verification-report.md'),
        verificationStatePath: path.join(scriptDirectory, 'factual-verification-state.json'),
        enrichmentReportPath: path.join(scriptDirectory, 'enrichment-report.json'),
        enrichmentQualityReportPath: path.join(scriptDirectory, 'enrichment-quality-report.json'),
        questionDataReportPath: path.join(scriptDirectory, 'question-data-report.json'),
        sourceRegistryPath: path.join(scriptDirectory, 'verification-sources.json'),
        examGuideBasis: 'Official AWS CLF-C02 exam guide',
        expectedCount: 495,
    },
    'aif-c01': {
        id: 'aif-c01',
        label: 'AWS Certified AI Practitioner (AIF-C01)',
        dataDir: path.join(projectDirectory, 'apps', 'frontend', 'src', 'data', 'aws', 'aif-c01'),
        reportDir: path.join(scriptDirectory, 'aif-c01'),
        sourcePath: path.join(scriptDirectory, 'aif-c01', 'aif-c01-bank.mjs'),
        reviewReportPath: path.join(scriptDirectory, 'aif-c01', 'question-review-report.json'),
        verificationReportPath: path.join(scriptDirectory, 'aif-c01', 'factual-verification-report.json'),
        verificationReportMarkdownPath: path.join(scriptDirectory, 'aif-c01', 'factual-verification-report.md'),
        verificationStatePath: path.join(scriptDirectory, 'aif-c01', 'factual-verification-state.json'),
        enrichmentReportPath: path.join(scriptDirectory, 'aif-c01', 'enrichment-report.json'),
        enrichmentQualityReportPath: path.join(scriptDirectory, 'aif-c01', 'enrichment-quality-report.json'),
        questionDataReportPath: path.join(scriptDirectory, 'aif-c01', 'question-data-report.json'),
        sourceRegistryPath: path.join(scriptDirectory, 'aif-c01', 'verification-sources.json'),
        examGuideBasis: 'Official AWS Certified AI Practitioner (AIF-C01) Exam Guide',
        expectedCount: 100,
    },
};

export function resolveCertConfig(argv = process.argv.slice(2)) {
    let certId = process.env.CERT_ID || 'clf-c02';
    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg.startsWith('--cert=')) {
            certId = arg.slice('--cert='.length);
        } else if (arg === '--cert' && argv[i + 1]) {
            certId = argv[i + 1];
            i += 1;
        }
    }
    const normalized = String(certId).trim().toLowerCase();
    const config = CERTIFICATES[normalized];
    if (!config) {
        throw new Error(`Unknown certification "${certId}". Supported: ${Object.keys(CERTIFICATES).join(', ')}`);
    }
    return config;
}

export function getProjectDirectory() {
    return projectDirectory;
}
