import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { PGlite } from '@electric-sql/pglite';
import type { Pool } from 'pg';
import type Redis from 'ioredis';
import { createApp } from '../src/main';
import { Settings } from '../src/security';

test('study API', async (t) => {
  const { generateKeyPair, exportJWK, SignJWT } = await import('jose');
  const { publicKey, privateKey } = await generateKeyPair('ES256');
  const jwk = await exportJWK(publicKey);
  let feed: unknown[] = [];
  let reads = 0;
  const provider = createServer((req, res) => {
    if (req.url === '/ai') {
      assert.equal(req.headers.authorization, 'Bearer private');
      res.setHeader('Content-Type', 'text/event-stream');
      res.end('data: [DONE]\n\n');
    } else if (req.url === '/cms') {
      reads++;
      assert.equal(req.headers.authorization, 'Bearer reader');
      res.end(JSON.stringify(feed));
    } else res.end(JSON.stringify({ keys: [jwk] }));
  });
  await new Promise<void>((resolve) =>
    provider.listen(0, '127.0.0.1', resolve),
  );
  t.after(() => {
    provider.close();
  });
  const issuer = 'http://127.0.0.1:' + (provider.address() as AddressInfo).port;
  const env: NodeJS.ProcessEnv = {
    JWT_ISSUER: issuer,
    JWT_JWKS_URL: issuer + '/keys',
    JWT_AUDIENCE: 'study',
    REDIS_URL: 'redis://localhost',
    DATABASE_URL: 'postgres://localhost',
    FRONTEND_ORIGIN: 'http://localhost:3000',
    CMS_WEBHOOK_SECRET: 'test',
  };
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(readFileSync('schema.sql', 'utf8'));
  await db.exec(
    'CREATE ROLE learner; GRANT SELECT, INSERT, UPDATE ON learner_records TO learner; SET ROLE learner',
  );
  const pool = {
    connect: async () => ({ query: db.query.bind(db), release() {} }),
    async end() {},
  } as unknown as Pool;
  const cache = new Map<string, string>();
  let quota = 0;
  let failInvalidation = false;
  const redis = {
    async get(k: string) {
      return cache.get(k);
    },
    async set(k: string, v: string, ...args: string[]) {
      if (args.includes('NX') && cache.has(k)) return null;
      cache.set(k, v);
      return 'OK';
    },
    async eval(
      _script: string,
      keys: number,
      event: string,
      generation: string,
      value: string,
    ) {
      if (keys === 1) return quota;
      if (failInvalidation) throw new Error('Redis unavailable');
      if (cache.has(event)) return 0;
      cache.set(generation, value);
      cache.set(event, '1');
      return 1;
    },
    disconnect() {},
  } as unknown as Redis;
  const app = await createApp(new Settings(env), pool, redis);
  await app.listen(0, '127.0.0.1');
  t.after(() => app.close());
  const base = await app.getUrl();
  const token = (sub: string, aud = 'study') =>
    new SignJWT({})
      .setProtectedHeader({ alg: 'ES256' })
      .setIssuer(issuer)
      .setSubject(sub)
      .setAudience(aud)
      .setExpirationTime('5m')
      .sign(privateKey);
  const alice = await token('alice');
  const bob = await token('bob');
  const get = (path: string, jwt = alice) =>
    fetch(base + path, { headers: { Authorization: 'Bearer ' + jwt } });
  const send = (path: string, data: unknown, method = 'PUT', headers = {}) =>
    fetch(base + path, {
      method,
      headers: {
        Authorization: 'Bearer ' + alice,
        'Content-Type': 'application/json',
        ...headers,
      },
      body: JSON.stringify(data),
    });
  const path = '/v1/me/CLF-C02/progress';
  const exam = '/v1/me/CLF-C02/exam-stats';
  await t.test('requires an API audience and valid signature', async () => {
    assert.equal((await fetch(base + '/health')).status, 200);
    assert.equal((await fetch(base + path)).status, 401);
    assert.equal((await get(path, await token('alice', 'other'))).status, 401);
    assert.equal((await get(path, alice + 'xyz')).status, 401);
  });
  await t.test('isolates learners and rejects stale saves', async () => {
    const data = {
      version: 1,
      topics: {
        '1:aws-caf': {
          attempts: 1,
          answeredIds: ['q6'],
          retryIds: ['q6'],
          correctFirstAttempt: 0,
        },
      },
    };
    assert.equal((await send(path, { data, revision: 0 })).status, 200);
    assert.equal((await send(path, { data, revision: 0 })).status, 409);
    assert.equal((await send(path, { data, revision: 1 })).status, 200);
    assert.equal((await send(path, { data, revision: 1 })).status, 409);
    assert.equal(
      (
        (await (await get(path, bob)).json()) as {
          revision: number;
          data: unknown;
        }
      ).revision,
      0,
    );
    assert.deepEqual(
      ((await (await get(path)).json()) as { revision: number; data: unknown })
        .data,
      data,
    );
    assert.equal(
      (await db.query('SELECT * FROM learner_records')).rows.length,
      0,
    );
    assert.equal((await send(exam, { revision: 0, data })).status, 400);
    assert.equal(
      (
        await send(exam, {
          revision: 0,
          data: { totalAppeared: 1, correct: 0, incorrectIds: ['q6'] },
        })
      ).status,
      200,
    );
    assert.equal(
      ((await (await get(path)).json()) as { revision: number; data: unknown })
        .revision,
      2,
    );
  });
  await t.test('verified content, cache and signed invalidation', async () => {
    const url = '/v1/certifications/CLF-C02/curriculum';
    const { practiceQuestions } = (await (
      await get(url)
    ).json()) as typeof import('../../frontend/src/data/aws/clf-c02/learning-manifest.json');
    assert.ok(practiceQuestions.length > 0);
    const question = practiceQuestions[0];
    const row = {
      question,
      status: 'published',
      verificationStatus: 'verified',
      citationUrl: question.citation.url,
    };
    feed = [
      row,
      { ...row, status: 'draft' },
      { ...row, verificationStatus: 'blocked' },
    ];
    env.CMS_API_URL = issuer + '/cms';
    env.CMS_READ_TOKEN = 'reader';
    const curriculum = (await (
      await get(url)
    ).json()) as typeof import('../../frontend/src/data/aws/clf-c02/learning-manifest.json');
    assert.deepEqual(curriculum.practiceQuestions, [question]);
    assert.equal(
      curriculum.taxonomy.domains.flatMap(
        (d: { topics: { questionIds: string[] }[] }) =>
          d.topics.flatMap((t) => t.questionIds),
      ).length,
      1,
    );
    await get(url);
    assert.equal(reads, 1);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac('sha256', 'test')
      .update(timestamp + '.{}')
      .digest('hex');
    const publish = (sig: string) =>
      send('/v1/cms/publish', {}, 'POST', {
        'x-timestamp': timestamp,
        'x-signature': sig,
      });
    assert.equal((await publish('0'.repeat(64))).status, 401);
    failInvalidation = true;
    assert.equal((await publish(signature)).status, 503);
    failInvalidation = false;
    assert.equal((await publish(signature)).status, 204);
    assert.equal((await publish(signature)).status, 401);
    await get(url);
    assert.equal(reads, 2);
  });
  await t.test('bounded AI streaming and rate limits', async () => {
    const chat = (message: string) =>
      send('/v1/bomma/chat', { message }, 'POST');
    assert.equal((await chat('hello')).status, 503);
    env.LLM_API_URL = issuer + '/ai';
    env.LLM_API_KEY = 'private';
    env.LLM_MODEL = 'test';
    assert.equal((await chat('x'.repeat(4001))).status, 400);
    assert.equal(await (await chat('hello')).text(), 'data: [DONE]\n\n');
    quota = 121;
    assert.equal((await get(path)).status, 429);
  });
});
