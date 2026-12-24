import type { NextConfig } from 'next';
import path from 'node:path';

const config: NextConfig = {
    turbopack: { root: path.resolve(process.cwd(), '../..') },
    reactStrictMode: true,
    devIndicators: false,
    async rewrites() {
        // Let Next serve real public files before resolving client-side study routes.
        return {
            fallback: [
                '/certifications',
                '/aws/clf-c02',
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
