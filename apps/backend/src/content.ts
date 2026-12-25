import {
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  RawBodyRequest,
  Req,
  ServiceUnavailableException,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';
import { Access, Cache, Settings } from './security';

function snapshot(file: string) {
  return JSON.parse(
    readFileSync(
      resolve(__dirname, '../../frontend/src/data', file + '.json'),
      'utf8',
    ),
  );
}
const catalog = snapshot('certifications');
const manifest: typeof import('../../frontend/src/data/aws/clf-c02/learning-manifest.json') =
  snapshot('aws/clf-c02/learning-manifest');
const guides = snapshot('aws/clf-c02/cheat-sheets');
const generation = 'cm:clf-c02:generation';
// Rotate first so a failed rotation never consumes the webhook's retry.
const invalidateOnce = `
  if redis.call('EXISTS', KEYS[1]) == 1 then return 0 end
  redis.call('SET', KEYS[2], ARGV[1])
  redis.call('SET', KEYS[1], '1', 'EX', 610)
  return 1
`;
const text = z.string().trim().min(1);
const question = z
  .object({
    id: z.string().regex(/^q\d+$/),
    domain: z.int().min(1).max(4),
    taskStatement: text,
    topic: text,
    concept: text,
    difficulty: z.enum(['easy', 'medium', 'hard']),
    text,
    options: z.array(z.object({ id: text, text })).min(2),
    answer: z.array(text).min(1),
    explanation: z.object({
      summary: text,
      whyCorrect: text,
      whyOthersWrong: z.record(z.string(), z.string()),
    }),
    examTip: z.string(),
    commonTrap: z.string(),
    citation: z.object({
      url: z.url({ protocol: /^https$/ }),
      excerpt: z.string(),
    }),
  })
  .refine((q) => {
    const options = new Set(q.options.map((o) => o.id));
    return (
      options.size === q.options.length &&
      new Set(q.answer).size === q.answer.length &&
      q.answer.every((a) => options.has(a))
    );
  });
export function verifiedExport(input: unknown) {
  const rows = z
    .array(
      z.object({
        status: text,
        verificationStatus: text,
        citationUrl: z.string().optional(),
        question: z.unknown(),
      }),
    )
    .parse(input);
  const published = rows
    .filter(
      (r) => r.status === 'published' && r.verificationStatus === 'verified',
    )
    .map((r) => {
      const q = question.parse(r.question);
      if (!r.citationUrl || r.citationUrl !== q.citation.url)
        throw new Error('Invalid citation');
      return q;
    });
  if (new Set(published.map((q) => q.id)).size !== published.length)
    throw new Error('Duplicate IDs');
  return published;
}
// The frontend indexes questions by topic. Never leave a draft ID in that index.
function curriculumFor(questions: z.infer<typeof question>[]) {
  const taxonomy = structuredClone(manifest.taxonomy);
  let indexed = 0;
  for (const domain of taxonomy.domains) {
    for (const topic of domain.topics) {
      const matches = questions.filter(
        (q) => q.domain === domain.number && q.topic === topic.name,
      );
      topic.questionIds = matches.map((q) => q.id);
      topic.verifiedCount = matches.length;
      topic.sourceUrls = [...new Set(matches.map((q) => q.citation.url))];
      indexed += matches.length;
    }
  }
  if (indexed !== questions.length) throw new Error('Unknown CMS topic');
  return { taxonomy, cheatSheets: guides, practiceQuestions: questions };
}

@Controller('v1')
export class ContentController {
  constructor(
    private settings: Settings,
    private cache: Cache,
  ) {}
  @Get('certifications')
  @UseGuards(Access)
  certifications() {
    return catalog;
  }

  @Get('certifications/CLF-C02/curriculum')
  @UseGuards(Access)
  async curriculum() {
    const { CMS_API_URL: url, CMS_READ_TOKEN: token } = this.settings.env;
    const base = { taxonomy: manifest.taxonomy, cheatSheets: guides };
    if (!url) return { ...base, practiceQuestions: manifest.practiceQuestions };
    if (!token) throw new ServiceUnavailableException();
    try {
      const redis = this.cache.redis;
      const key =
        generation + ':' + ((await redis.get(generation)) ?? 'initial');
      const cached = await redis.get(key);
      if (cached) return curriculumFor(JSON.parse(cached));
      const res = await fetch(url, {
        headers: { Authorization: 'Bearer ' + token },
        signal: AbortSignal.timeout(8000),
        redirect: 'error',
      });
      if (!res.ok) throw new Error();
      const questions = verifiedExport(await res.json());
      const result = curriculumFor(questions);
      await redis.set(key, JSON.stringify(questions), 'EX', 300);
      return result;
    } catch {
      throw new ServiceUnavailableException('Curriculum unavailable');
    }
  }
  @Post('cms/publish')
  @HttpCode(204)
  async invalidate(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-timestamp') timestamp: string,
    @Headers('x-signature') signature: string,
  ) {
    const secret = this.settings.env.CMS_WEBHOOK_SECRET;
    if (
      !secret ||
      !req.rawBody ||
      !/^\d{10}$/.test(timestamp) ||
      Math.abs(Date.now() / 1000 - Number(timestamp)) > 300 ||
      !/^[a-f0-9]{64}$/.test(signature)
    )
      throw new UnauthorizedException();
    const digest = createHmac('sha256', secret)
      .update(timestamp + '.')
      .update(req.rawBody)
      .digest();
    if (!timingSafeEqual(digest, Buffer.from(signature, 'hex')))
      throw new UnauthorizedException();
    const redis = this.cache.redis;
    const accepted = await redis
      .eval(invalidateOnce, 2, 'cm:event:' + signature, generation, randomUUID())
      .catch(() => {
        throw new ServiceUnavailableException('Retry cache invalidation');
      });
    if (!accepted) throw new UnauthorizedException();
  }
}
