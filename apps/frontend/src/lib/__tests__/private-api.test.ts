import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '../../app/api/ollama/route';
import { connectOllama, requestOllama } from '../ollama';

const key = 'test-only-'.repeat(4);
const url = 'http://localhost/api/ollama';

afterEach(async () => {
    await connectOllama('');
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

describe('local AI access', () => {
    it('blocks both operations before contacting Ollama without a valid key', async () => {
        const upstream = vi.fn();
        vi.stubGlobal('fetch', upstream);
        vi.stubEnv('CERTYMENTOR_AI_KEY', '');
        expect((await GET(new Request(url))).status).toBe(503);
        vi.stubEnv('CERTYMENTOR_AI_KEY', key);
        expect((await GET(new Request(url))).status).toBe(401);
        const wrong = new Request(url, {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + 'x'.repeat(key.length) },
        });
        expect((await POST(wrong)).status).toBe(401);
        expect(upstream).not.toHaveBeenCalled();
    });

    it('authenticates discovery and streaming without passing the key to Ollama', async () => {
        vi.stubEnv('CERTYMENTOR_AI_KEY', key);
        const stream = '{"message":{"content":"hello"}}\n';
        const upstream = vi.fn(async (target: string, init: RequestInit) => {
            expect(new Headers(init.headers).has('authorization')).toBe(false);
            expect(init.redirect).toBe('error');
            if (target.endsWith('/tags')) return Response.json({ models: [{ name: 'local' }] });
            expect(target).toBe('http://127.0.0.1:11434/api/chat');
            return new Response(stream);
        });
        vi.stubGlobal('fetch', (target: string, init: RequestInit) => {
            if (target !== '/api/ollama') return upstream(target, init);
            expect(init.mode).toBe('same-origin');
            expect(init.cache).toBe('no-store');
            const request = new Request(url, init);
            return request.method === 'POST' ? POST(request) : GET(request);
        });
        expect(await connectOllama(key)).toBe(true);
        const response = await requestOllama({
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ model: 'local', messages: [{ role: 'user', content: 'hi' }] }),
        });
        expect(await response.text()).toBe(stream);
        expect(upstream).toHaveBeenCalledTimes(2);
    });
});
