import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import next from 'next';

const readJson = async path => JSON.parse(await readFile(path, 'utf8'));

test('production study workspace', { timeout: 90000 }, async t => {
    const app = next({ dev: false, hostname: '127.0.0.1' });
    const server = createServer(app.getRequestHandler());
    t.after(async () => {
        if (server.listening) {
            server.closeAllConnections();
            await new Promise(resolve => server.close(resolve));
        }
        await app.close();
    });
    await app.prepare();
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;

    async function get(path, type) {
        assert.ok(path.startsWith('/') && !path.startsWith('//'), path);
        const response = await fetch(origin + path, { redirect: 'error', signal: AbortSignal.timeout(10000) });
        assert.equal(response.status, 200, path);
        assert.match(response.headers.get('content-type') ?? '', type, path);
        const bytes = Buffer.from(await response.arrayBuffer());
        assert.ok(bytes.length, path);
        return bytes;
    }

    const worker = (await get('/sw.js', /javascript/)).toString();
    const routes = ['/', '/certifications'];
    for (const code of ['clf-c02', 'aif-c01']) {
        const data = 'src/data/aws/' + code;
        const { taxonomy } = await readJson(data + '/learning-manifest.json');
        const guides = await readJson(data + '/cheat-sheets.json');
        const root = '/aws/' + code;
        const prefix = code === 'clf-c02' ? '' : root;
        const domain = taxonomy.domains[0];
        routes.push(root, prefix + '/learn', prefix + '/learn/' + domain.number + '/' + domain.topics[0].slug,
            prefix + '/flashcards', prefix + '/practice-questions?mode=standard', prefix + '/cheatsheets/' + guides[0].id);

        await t.test(code + ' publishes every catalog guide and linked diagram offline', async () => {
            const assets = new Set();
            for (const guide of guides) {
                const path = '/study-materials/' + (code === 'clf-c02' ? '' : code + '/') + guide.id;
                const html = (await get(path, /text\/html/)).toString();
                assert.match(html, /<body\b/i, path);
                assert.ok(worker.includes(path), 'Missing from precache ' + path);
                for (const [, url] of html.matchAll(/<img\b[^>]*\bsrc=["'](\/diagrams\/[^"']+)["']/gi)) assets.add(url);
            }
            if (code === 'aif-c01') assert.ok(assets.size >= 3);
            for (const url of assets) {
                const image = await get(url, /image\//);
                assert.ok(image.length > 1000, url);
                assert.ok(worker.includes(url), url);
            }
        });
    }
    await t.test('dashboard and lesson deep links serve the production shell and bundles', async () => {
        const scripts = new Set();
        for (const route of routes) {
            const html = (await get(route, /text\/html/)).toString();
            assert.match(html, /<title>Certification Mentor/, route);
            const chunks = [...html.matchAll(/<script\b[^>]*\bsrc="(\/_next\/static\/[^"]+\.js)"/g)];
            assert.ok(chunks.length, route);
            for (const [, path] of chunks) scripts.add(path);
        }
        for (const path of scripts) await get(path, /javascript/);
        t.diagnostic(routes.length + ' routes and ' + scripts.size + ' JavaScript bundles');
    });
});
