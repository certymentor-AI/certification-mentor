import { useLocation, useParams } from 'react-router-dom';
import { getCertificationConfig, type CertificationConfig } from './certifications';

/**
 * Resolve the active certification configuration from route params or URL path.
 */
export function useCertification(): CertificationConfig {
    const { pathname } = useLocation();
    const { certSlug } = useParams<{ certSlug?: string }>();
    return getCertificationConfig(certSlug ?? pathname);
}
