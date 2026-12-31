import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync } from 'node:fs';
import manifest from '../../data/aws/aif-c01/learning-manifest.json';
import normalized from '../../data/aws/aif-c01/questions.normalized.json';
import cheatSheets from '../../data/aws/aif-c01/cheat-sheets.json';
import domains from '../../data/aws/aif-c01/question-domains.json';
import report from '../../../../../scripts/question-data/aif-c01/factual-verification-report.json';
import { getDomains, getTotals } from '../curriculum';
import { getCurriculumQuestions, getSimulatorQuestions } from '../questionEligibility';

describe('AIF-C01 certification integration & quality checks', () => {
    it('defines all five official AIF-C01 domains with 100% total weighting', () => {
        const domainList = getDomains('aif-c01');
        expect(domainList.map((d) => d.number)).toEqual([1, 2, 3, 4, 5]);
        expect(domainList.map((d) => d.weightPercent)).toEqual([20, 24, 28, 14, 14]);
        const sum = domainList.reduce((acc, d) => acc + d.weightPercent, 0);
        expect(sum).toBe(100);
    });

    it('defaults imported AIF-C01 questions to needs-review rather than auto-verified', () => {
        expect(report.items).toHaveLength(100);
        for (const item of report.items) {
            expect(item.status).toBe('needs-review');
        }
        const totals = getTotals('aif-c01');
        expect(totals.totalQuestions).toBe(100);
        expect(totals.practiceEligible).toBe(0);
        expect(totals.excluded['needs-review']).toBe(100);
        expect(manifest.practiceQuestions).toHaveLength(0);
        expect(getCurriculumQuestions('aif-c01')).toHaveLength(0);
    });

    it('keeps all 100 questions available in the wider simulator pool with isVerified: false', () => {
        const sim = getSimulatorQuestions('aif-c01');
        expect(sim).toHaveLength(100);
        expect(Object.keys(domains)).toHaveLength(100);
        for (const q of sim) {
            expect(q.isVerified).toBe(false);
            expect(q.options.length).toBeGreaterThanOrEqual(4);
            expect(q.answer.length).toBeGreaterThanOrEqual(1);
        }
    });

    it('maintains a balanced answer distribution across all 100 questions', () => {
        const single: Record<string, number> = { A: 0, B: 0, C: 0, D: 0 };
        const multi: Record<string, number> = {};
        let singleTotal = 0;
        let multiTotal = 0;

        for (const q of normalized) {
            const ans = [...q.answer].sort();
            if (ans.length === 1) {
                singleTotal += 1;
                single[ans[0]] = (single[ans[0]] ?? 0) + 1;
            } else {
                multiTotal += 1;
                const key = ans.join('');
                multi[key] = (multi[key] ?? 0) + 1;
            }
        }

        expect(singleTotal).toBe(78);
        for (const letter of ['A', 'B', 'C', 'D']) {
            const share = single[letter] / singleTotal;
            expect(share).toBeGreaterThanOrEqual(0.2);
            expect(share).toBeLessThanOrEqual(0.3);
        }

        expect(multiTotal).toBe(22);
        expect(Object.keys(multi).length).toBeGreaterThanOrEqual(6);
        for (const count of Object.values(multi)) {
            expect(count / multiTotal).toBeLessThanOrEqual(0.25);
        }
    });

    it('ships all AIF-C01 study materials and diagram assets under isolated paths', () => {
        const dirUrl = new URL('../../../public/study-materials/aif-c01/', import.meta.url);
        const files = readdirSync(dirUrl).filter((f) => f.endsWith('.html'));
        expect(cheatSheets.map((s) => s.id).sort()).toEqual(files.sort());

        for (const img of ['ml-taxonomy.jpg', 'rag-pipeline.jpg', 'bedrock-architecture.jpg']) {
            expect(existsSync(new URL(`../../../public/diagrams/${img}`, import.meta.url))).toBe(true);
        }
    });
});
