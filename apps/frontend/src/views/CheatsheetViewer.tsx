import { getCheatSheet } from '../lib/curriculum';
import { certRoute } from '../lib/certifications';
import { useCertification } from '../lib/useCertification';
import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import './CheatsheetViewer.css';

/**
 * Certification-scoped cheat-sheet reader.
 *
 * The source files are standalone HTML documents with their own inline
 * <style> blocks. Those are stripped and the page body is injected so the
 * sheet inherits the app's tokens and therefore follows the active theme.
 */
export default function CheatsheetViewer() {
    const { id } = useParams();
    const cert = useCertification();
    const sheet = getCheatSheet(id, cert.id);
    const cacheKey = `${cert.id}:${id}`;

    const [state, setState] = useState({ key: cacheKey, status: sheet ? 'loading' : 'error', html: '' });

    if (state.key !== cacheKey) {
        setState({ key: cacheKey, status: sheet ? 'loading' : 'error', html: '' });
    }

    useEffect(() => {
        if (!sheet) return;
        let cancelled = false;

        window.scrollTo(0, 0);

        fetch(`${cert.studyMaterialsBasePath}/${sheet.id}`)
            .then((res) => {
                if (!res.ok) throw new Error('File not found');
                return res.text();
            })
            .then((html) => {
                if (cancelled) return;
                const doc = new DOMParser().parseFromString(html, 'text/html');
                doc.querySelectorAll('style').forEach((node) => node.remove());
                setState({ key: cacheKey, status: 'ready', html: doc.body.innerHTML });
            })
            .catch((err) => {
                if (cancelled) return;
                console.error(err);
                setState({ key: cacheKey, status: 'error', html: '' });
            });

        return () => {
            cancelled = true;
        };
    }, [cacheKey, cert.studyMaterialsBasePath, sheet]);

    return (
        <div className="page">
            <div className="viewer">
                <div className="viewer__bar">
                    <Link to={certRoute(cert.id, '#cheatsheets')} className="btn btn--ghost btn--sm">
                        <i className="fa-solid fa-arrow-left" aria-hidden="true"></i>
                        All cheat sheets
                    </Link>
                    {state.status === 'ready' && (
                        <span className="viewer__label">
                            <i className="fa-solid fa-file-lines" aria-hidden="true"></i>
                            {sheet?.title}
                        </span>
                    )}
                </div>

                {state.status === 'loading' && (
                    <div className="viewer__panel viewer__panel--loading" role="status">
                        <i className="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>
                        <p>Loading cheat sheet…</p>
                    </div>
                )}

                {state.status === 'error' && (
                    <div className="viewer__panel viewer__panel--error">
                        <div className="empty-state__icon">
                            <i className="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
                        </div>
                        <h3>This cheat sheet could not be loaded</h3>
                        <p>
                            The file <code>{id}</code> was not found. It may have been renamed or
                            removed from the build.
                        </p>
                        <div className="empty-state__actions">
                            <Link to={certRoute(cert.id, '')} className="btn btn--primary">Back to dashboard</Link>
                            <Link to={certRoute(cert.id, '/learn')} className="btn btn--secondary">Browse curriculum</Link>
                        </div>
                    </div>
                )}

                {state.status === 'ready' && (
                    <article
                        className="cheatsheet-content"
                        dangerouslySetInnerHTML={{ __html: state.html }}
                    />
                )}
            </div>
        </div>
    );
}
