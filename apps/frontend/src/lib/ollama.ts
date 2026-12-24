/**
 * Ollama integration for CloudMentor AI.
 *
 * Connects through the same-origin Next.js API.
 * Uses streaming so responses appear token-by-token in the chat UI.
 *
 * The system prompt is tuned for AWS CLF-C02 study assistance. The model
 * is whatever is available locally.
 */

// The local developer key expires from this tab on reload.
let accessKey = '';

export async function requestOllama(init: RequestInit) {
    if (!accessKey) throw new Error('Connect local AI first.');
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${accessKey}`);
    headers.set('Accept', init.method === 'POST' ? 'application/x-ndjson' : 'application/json');
    return fetch('/api/ollama', {
        ...init,
        headers,
        mode: 'same-origin',
        redirect: 'error',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
    });
}

export async function connectOllama(key: string) {
    accessKey = key.trim();
    const status = await checkOllama();
    if (!status.ok) accessKey = '';
    return status.ok;
}

const SYSTEM_PROMPT = `You are CloudMentor AI, a friendly and knowledgeable AWS Cloud Practitioner (CLF-C02) study assistant.

Your role:
- Help students understand AWS services, concepts, and exam topics.
- Give clear, concise explanations without unnecessary jargon.
- When comparing services, use short bullet points or numbered lists.
- Mention the relevant AWS Well-Architected pillar or exam domain when helpful.
- If you are unsure about something, say so honestly rather than guessing.

Formatting rules (IMPORTANT — follow these strictly):
- Never use markdown bold (**text**), italic (*text*), or heading markers (##).
- Never use asterisks (*) for bullet points — use a dash (-) instead.
- Keep paragraphs short (2-3 sentences max).
- Use plain numbered lists (1. 2. 3.) or dash lists (- item) for structure.
- For code or CLI examples, just indent them with spaces — no backtick fences.
- Do not add decorative symbols, emojis, or ASCII art.

You are NOT an official AWS product. You are a study companion built into a learning workspace.`;

/**
 * Strip residual markdown formatting from a text chunk.
 * Ollama models sometimes emit bold/italic markers despite the system prompt.
 */
export function cleanMarkdown(text: string) {
    return text
        .replace(/\*\*(.+?)\*\*/g, '$1')   // **bold**
        .replace(/\*(.+?)\*/g, '$1')        // *italic*
        .replace(/__(.+?)__/g, '$1')        // __bold__
        .replace(/_(.+?)_/g, '$1')          // _italic_
        .replace(/^#{1,6}\s+/gm, '')        // ### headings
        .replace(/```[\s\S]*?```/g, (m) =>  // code fences → indented
            m.replace(/```\w*\n?/g, '').split('\n').map(l => '    ' + l).join('\n'))
        .replace(/`([^`]+)`/g, '$1');       // inline code
}

/**
 * Check whether Ollama is reachable and has at least one model.
 * @returns {Promise<{ok: boolean, model: string|null}>}
 */
export async function checkOllama() {
    if (!accessKey) return { ok: false, model: null };
    try {
        const res = await requestOllama({ signal: AbortSignal.timeout(4000) });
        if (!res.ok) return { ok: false, model: null };
        const data = await res.json();
        const models: { name: string }[] = data?.models ?? [];
        if (models.length === 0) return { ok: false, model: null };
        return { ok: true, model: models[0].name };
    } catch {
        return { ok: false, model: null };
    }
}

export const MAX_INPUT_LENGTH = 1000;

/**
 * Send a chat message to Ollama and stream the response.
 *
 * @param {Array<{role: string, content: string}>} messages  conversation history
 * @param {string} model                                      model name
 * @param {(token: string) => void} onToken                   called for each chunk
 * @param {AbortSignal} [signal]                               optional abort signal
 * @returns {Promise<string>} the full response text
 */
export async function streamChat(messages: { role: string; content: string }[], model: string, onToken: (text: string) => void, signal?: AbortSignal) {
    if (!Array.isArray(messages) || messages.length === 0) {
        throw new Error('Message list cannot be empty.');
    }

    const lastMessage = messages[messages.length - 1];
    if (lastMessage?.role === 'user') {
        const content = (lastMessage.content || '').trim();
        if (!content) {
            throw new Error('Message cannot be empty.');
        }
        if (content.length > MAX_INPUT_LENGTH) {
            throw new Error(`Message exceeds maximum limit of ${MAX_INPUT_LENGTH} characters.`);
        }
    }

    const body = {
        model,
        messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...messages],
        stream: true,
    };

    // Combine caller signal with a 30-second timeout
    const timeoutSignal = AbortSignal.timeout(30000);
    const combinedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

    let res;
    try {
        res = await requestOllama({
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            signal: combinedSignal,
        });
    } catch (fetchErr) {
        if (!(fetchErr instanceof Error)) throw fetchErr;
        if (fetchErr.name === 'TimeoutError') {
            throw new Error('Ollama request timed out after 30 seconds.');
        }
        if (fetchErr.name === 'AbortError') {
            throw fetchErr;
        }
        throw new Error('Could not connect to Ollama. Ensure Ollama is running on port 11434.');
    }

    if (!res.ok) {
        const errText = await res.text().catch(() => 'Unknown error');
        throw new Error(`Ollama returned status ${res.status}: ${errText.slice(0, 100)}`);
    }

    if (!res.body) throw new Error('Missing response stream');
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let full = '';
    // NDJSON frames can be split across network chunks, so keep the trailing
    // partial line and prepend it to the next chunk before parsing.
    let buffer = '';

    const handleLine = (line: string) => {
        if (!line.trim()) return;
        let parsed;
        try {
            parsed = JSON.parse(line);
        } catch {
            // A malformed complete line — skip it rather than dropping the stream.
            return;
        }
        if (parsed?.error) {
            throw new Error(`Ollama error: ${parsed.error}`);
        }
        const token = parsed?.message?.content ?? '';
        if (token) {
            full += token;
            onToken(cleanMarkdown(full));
        }
    };

    while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
            handleLine(line);
        }
    }

    // Flush any final partial line (a stream that ends without a trailing \n).
    handleLine(buffer);

    return cleanMarkdown(full);
}
