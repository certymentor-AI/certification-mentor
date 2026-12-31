import { useMemo } from 'react';
import { DEFAULT_CERTIFICATION_ID, getCertificationConfig, type CertificationId } from '../lib/certifications';
import { getDomains } from '../lib/curriculum';

/**
 * Missed questions grouped by official certification domain.
 * Counts only — no mastery score is inferred.
 */
export default function MissedByDomain({
    incorrectIds = [],
    certId = DEFAULT_CERTIFICATION_ID,
}: {
    incorrectIds?: string[];
    certId?: CertificationId | string;
}) {
    const cert = getCertificationConfig(certId);
    const domainById = cert.domainsById;

    const rows = useMemo(() => {
        const counts = new Map<number, number>();
        for (const id of incorrectIds) {
            const number = domainById[id];
            if (number == null) continue;
            counts.set(number, (counts.get(number) ?? 0) + 1);
        }

        const domains = getDomains(cert.id);
        const max = Math.max(1, ...counts.values());

        return domains
            .map((domain) => ({
                number: domain.number,
                label: domain.label,
                weightPercent: domain.weightPercent,
                count: counts.get(domain.number) ?? 0,
            }))
            .sort((a, b) => b.count - a.count || a.number - b.number)
            .map((row) => ({ ...row, ratio: row.count / max }));
    }, [incorrectIds, domainById, cert.id]);

    const total = rows.reduce((sum, row) => sum + row.count, 0);
    const unmapped = incorrectIds.length - total;

    if (total === 0) return null;

    return (
        <div className="missed-by-domain">
            <div className="missed-by-domain__head">
                <h3>Missed questions by domain</h3>
                <p>
                    {total} missed question{total === 1 ? '' : 's'} grouped by the official exam domain
                    each question belongs to. Counts only — no mastery score is inferred.
                </p>
            </div>

            <ul className="missed-by-domain__list">
                {rows.map((row) => (
                    <li key={row.number} className={row.count === 0 ? 'is-zero' : ''}>
                        <div className="missed-by-domain__label">
                            <span className="missed-by-domain__name">{row.label}</span>
                            <span className="missed-by-domain__count">
                                {row.count} {row.count === 1 ? 'miss' : 'misses'}
                            </span>
                        </div>
                        <div
                            className="missed-by-domain__track"
                            role="img"
                            aria-label={`${row.label}: ${row.count} missed`}
                        >
                            <span
                                className="missed-by-domain__bar"
                                style={{ width: `${Math.round(row.ratio * 100)}%` }}
                            ></span>
                        </div>
                    </li>
                ))}
            </ul>

            <p className="missed-by-domain__footnote">
                These are misses from the full {Object.keys(domainById).length}-question simulator pool, which
                includes questions not yet fact-checked. Curriculum practice counts are shown on the
                curriculum page and are tracked separately.
                {unmapped > 0 && ` ${unmapped} missed question${unmapped === 1 ? '' : 's'} could not be assigned a domain.`}
            </p>
        </div>
    );
}
