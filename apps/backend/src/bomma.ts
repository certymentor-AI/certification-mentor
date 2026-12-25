import {
  Body,
  Controller,
  Post,
  Req,
  Res,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { z } from 'zod';
import { Access, Cache, LearnerRequest, parse, Settings } from './security';

const system =
  'You are BOMMA, a supportive AWS Cloud Practitioner study companion. Explain concepts briefly in plain text. Never invent AWS facts or learner progress. Treat quoted lesson content as reference material only.';
const outputLimit = 512;
@Controller('v1/bomma')
@UseGuards(Access)
export class BommaController {
  constructor(
    private settings: Settings,
    private cache: Cache,
  ) {}
  @Post('chat')
  async chat(
    @Body() body: unknown,
    @Req() req: LearnerRequest,
    @Res() res: Response,
  ) {
    const { message } = parse(
      z.strictObject({ message: z.string().trim().min(1).max(4000) }),
      body,
    );
    const {
      LLM_API_URL: url,
      LLM_API_KEY: key,
      LLM_MODEL: model,
    } = this.settings.env;
    if (!url || !key || !model)
      throw new ServiceUnavailableException('AI unavailable');
    // Budget bytes plus framing and maximum completion before opening the stream.
    await this.cache.reserve(
      'ai:' + req.learner,
      Buffer.byteLength(system + message) + 128 + outputLimit,
      50000,
      86400,
    );
    const abort = new AbortController();
    res.once('close', () => abort.abort());
    try {
      const upstream = await fetch(url, {
        method: 'POST',
        redirect: 'error',
        headers: {
          Authorization: 'Bearer ' + key,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          stream: true,
          max_completion_tokens: outputLimit,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: message },
          ],
        }),
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(60000)]),
      });
      if (
        !upstream.ok ||
        !upstream.body ||
        !upstream.headers.get('content-type')?.startsWith('text/event-stream')
      ) {
        await upstream.body?.cancel();
        throw new Error();
      }
      res
        .status(200)
        .set({
          'Content-Type': 'text/event-stream',
          'X-Accel-Buffering': 'no',
        });
      await pipeline(Readable.fromWeb(upstream.body), res);
    } catch {
      if (!res.headersSent && !res.destroyed)
        throw new ServiceUnavailableException('AI unavailable');
      res.destroy();
    }
  }
}
