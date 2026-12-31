import { readFile } from 'node:fs/promises';
import { generateSW } from 'workbox-build';

const revision = (await readFile('.next/BUILD_ID', 'utf8')).trim();
const { count, warnings } = await generateSW({
    swDest: 'public/sw.js',
    globDirectory: '.',
    globPatterns: [
        '.next/static/**/*.{js,css,woff2,webp,svg,png}',
        'public/*.{svg,jpg,pdf,webmanifest}',
        'public/study-materials/**/*.html',
        'public/diagrams/*.jpg',
    ],
    modifyURLPrefix: { '.next/static/': '/_next/static/', 'public/': '/' },
    additionalManifestEntries: [{ url: '/', revision }],
    navigateFallback: '/',
    navigateFallbackAllowlist: [/^\/(?:certifications|aws\/(?:clf-c02|aif-c01)|learn|flashcards|practice-questions|cheatsheets)(?:[/?]|$)/],
    cleanupOutdatedCaches: true,
    clientsClaim: true,
    skipWaiting: true,
    inlineWorkboxRuntime: true,
    sourcemap: false,
});
for (const warning of warnings) console.warn(warning);
console.log(`Offline cache includes ${count} files`);
