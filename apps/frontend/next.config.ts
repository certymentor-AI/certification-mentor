import type { NextConfig } from 'next';
import path from 'node:path';

const config: NextConfig = {
    turbopack: { root: path.resolve(process.cwd(), '../..') },
    reactStrictMode: true,
    devIndicators: false,
    poweredByHeader: false,
    async headers() {
        return [
            {
                source: '/:path*',
                headers: [
                    { key: 'X-Content-Type-Options', value: 'nosniff' },
                    { key: 'X-Frame-Options', value: 'DENY' },
                    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
                    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
                    {
                        key: 'Content-Security-Policy',
                        value: "base-uri 'self'; frame-ancestors 'none'; object-src 'none'; form-action 'self'",
                    },
                ],
            },
            {
                source: '/api/:path*',
                headers: [{ key: 'Cache-Control', value: 'private, no-store' }],
            },
        ];
    },
    async rewrites() {
        // Let Next serve real public files before resolving client-side study routes.
        return {
            fallback: [
                '/certifications',
                '/aws/clf-c02/:path*',
                '/aws/aif-c01/:path*',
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
