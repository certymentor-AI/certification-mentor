import { timingSafeEqual } from 'node:crypto';

const provider = 'http://127.0.0.1:11434/api';

function authorize(request: Request) {
    const key = process.env.CERTYMENTOR_AI_KEY;
    if (!key || key.length < 32) {
        return new Response('Local AI access is disabled.', { status: 503 });
    }

    const supplied = Buffer.from(request.headers.get('authorization') ?? '');
    const expected = Buffer.from(`Bearer ${key}`);
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
        return new Response('AI access key required.', {
            status: 401,
            headers: { 'WWW-Authenticate': 'Bearer realm="CertyMentor"' },
        });
    }
}

// Only send the validated chat payload to the local service. Keep credentials here.
async function forward(request: Request, chat?: object) {
    try {
        const upstream = await fetch(chat ? `${provider}/chat` : `${provider}/tags`, {
            method: chat ? 'POST' : 'GET',
            headers: chat ? { 'Content-Type': 'application/json' } : {},
            body: chat ? JSON.stringify(chat) : undefined,
            signal: AbortSignal.any([request.signal, AbortSignal.timeout(chat ? 30000 : 3000)]),
            redirect: 'error',
            cache: 'no-store',
        });
        if (!upstream.ok) return new Response('Local AI request failed.', { status: 502 });
        return new Response(upstream.body, {
            headers: { 'Content-Type': chat ? 'application/x-ndjson' : 'application/json' },
        });
    } catch {
        return new Response('Local AI is unavailable.', { status: 502 });
    }
}

export async function GET(request: Request) {
    return authorize(request) ?? forward(request);
}

export async function POST(request: Request) {
    const denied = authorize(request);
    if (denied) return denied;
    if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
        return new Response(null, { status: 415 });
    }

    const input = await request.json().catch(() => null);
    if (typeof input?.model !== 'string' || !input.model || input.model.length > 200 ||
        !Array.isArray(input.messages) || !input.messages.length) {
        return new Response('Invalid chat request.', { status: 400 });
    }
    const messages = [];
    for (const message of input.messages) {
        if (!['user', 'system', 'assistant'].includes(message?.role) || typeof message.content !== 'string') {
            return new Response('Invalid chat message.', { status: 400 });
        }
        messages.push({ role: message.role, content: message.content });
    }
    return forward(request, {
        model: input.model,
        messages,
        stream: true,
        options: { num_predict: 320 },
    });
}
