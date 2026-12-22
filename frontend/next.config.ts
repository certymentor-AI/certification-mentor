import type { NextConfig } from 'next';

const config: NextConfig = {
    turbopack: { root: process.cwd() },
    reactStrictMode: true,
    devIndicators: false,
    async rewrites() {
        // Let Next serve real public files before resolving client-side study routes.
        return {
            fallback: [
                '/learn',
                '/learn/:domain/:topic',
                '/practice-questions',
                '/flashcards',
                '/cheatsheets/:id',
            ].map(source => ({ source, destination: '/' })),
        };
    },
};

export default config;
