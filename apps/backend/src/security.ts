import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  HttpException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { createHash } from 'node:crypto';
import Redis from 'ioredis';
import { z } from 'zod';

export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new BadRequestException('Invalid request data');
  return result.data;
}

export class Settings {
  constructor(readonly env: NodeJS.ProcessEnv) {
    for (const key of [
      'JWT_ISSUER',
      'JWT_JWKS_URL',
      'JWT_AUDIENCE',
      'REDIS_URL',
      'DATABASE_URL',
      'FRONTEND_ORIGIN',
    ]) {
      if (!env[key]) throw new Error('Missing ' + key);
    }
    for (const key of [
      'JWT_ISSUER',
      'JWT_JWKS_URL',
      'CMS_API_URL',
      'LLM_API_URL',
      'FRONTEND_ORIGIN',
    ]) {
      if (!env[key]) continue;
      const url = new URL(env[key]);
      if (
        url.protocol !== 'https:' &&
        !(
          url.protocol === 'http:' &&
          ['localhost', '127.0.0.1'].includes(url.hostname)
        )
      )
        throw new Error('HTTPS required for ' + key);
    }
  }
}

export type LearnerRequest = Request & { learner: string };
@Injectable()
export class Identity {
  constructor(private settings: Settings) {}
  private async verifier() {
    const { createRemoteJWKSet, jwtVerify } = await import('jose');
    const env = this.settings.env;
    const jwks = createRemoteJWKSet(new URL(env.JWT_JWKS_URL!));
    return async (token: string) =>
      (
        await jwtVerify(token, jwks, {
          algorithms: ['RS256', 'ES256'],
          issuer: env.JWT_ISSUER!,
          audience: env.JWT_AUDIENCE!,
          requiredClaims: ['sub', 'exp'],
        })
      ).payload;
  }
  private verify = this.verifier();
  async authenticate(header?: string) {
    const match = header?.match(/^Bearer ([^ ]+)$/i);
    if (!match) throw new UnauthorizedException();
    try {
      const { iss, sub } = await (await this.verify)(match[1]);
      if (typeof sub !== 'string' || !sub.trim()) throw new Error();
      return createHash('sha256')
        .update(JSON.stringify([iss, sub]))
        .digest('hex');
    } catch {
      throw new UnauthorizedException();
    }
  }
}
@Injectable()
export class Cache {
  constructor(readonly redis: Redis) {}
  onModuleDestroy() {
    this.redis.disconnect();
  }
  async reserve(key: string, amount: number, limit: number, seconds: number) {
    const bucket = Math.floor(Date.now() / 1000 / seconds);
    const used = await this.redis
      .eval(
        "local n=redis.call('INCRBY',KEYS[1],ARGV[1]); if n==tonumber(ARGV[1]) then redis.call('EXPIRE',KEYS[1],ARGV[2]) end; return n",
        1,
        'cm:' + key + ':' + bucket,
        amount,
        seconds,
      )
      .catch(() => {
        throw new ServiceUnavailableException();
      });
    if (Number(used) > limit) throw new HttpException('Quota exceeded', 429);
  }
}
@Injectable()
export class Access implements CanActivate {
  constructor(
    private identity: Identity,
    private cache: Cache,
  ) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<LearnerRequest>();
    req.learner = await this.identity.authenticate(req.headers.authorization);
    await this.cache.reserve('requests:' + req.learner, 1, 120, 60);
    return true;
  }
}
