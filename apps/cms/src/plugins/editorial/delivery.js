const { createHmac, randomUUID, timingSafeEqual } = require('node:crypto');
function matches(value, token) {
  const a = Buffer.from(value || ''),
    b = Buffer.from('Bearer ' + token);
  return a.length === b.length && timingSafeEqual(a, b);
}
async function notify(env, id, revision) {
  if (!env.CMS_WEBHOOK_URL) return 'disabled';
  const timestamp = String(Math.floor(Date.now() / 1000));
  const body = JSON.stringify({ event: randomUUID(), id, revision });
  const signature = createHmac('sha256', env.CMS_WEBHOOK_SECRET)
    .update(timestamp + '.' + body)
    .digest('hex');
  try {
    const res = await fetch(env.CMS_WEBHOOK_URL, {
      method: 'POST',
      redirect: 'error',
      body,
      headers: {
        'Content-Type': 'application/json',
        'X-Timestamp': timestamp,
        'X-Signature': signature,
      },
      signal: AbortSignal.timeout(4000),
    });
    await res.body?.cancel();
    return res.ok ? 'sent' : 'failed';
  } catch {
    return 'failed';
  }
}
module.exports = { matches, notify };
