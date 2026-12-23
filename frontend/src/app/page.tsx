'use client';

import dynamic from 'next/dynamic';
import { useEffect } from 'react';

// The study workspace reads browser storage and creates randomized decks on mount.
const Workspace = dynamic(() => import('../Workspace'), {
    ssr: false,
    loading: () => <main className="page" role="status">Loading Certification Mentor…</main>,
});

export default function Home() {
    useEffect(() => {
        if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
            navigator.serviceWorker.register('/sw.js').catch(error => {
                console.error('Offline study is unavailable', error);
            });
        }
    }, []);

    return <Workspace />;
}
