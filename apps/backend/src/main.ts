import 'reflect-metadata';
import { Controller, Get, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import Redis from 'ioredis';
import { Pool } from 'pg';
import { Access, Cache, Identity, Settings } from './security';
import { LearnerController, Records } from './records';
import { ContentController } from './content';
import { BommaController } from './bomma';

@Controller()
class Health {
  @Get('health')
  health() {
    return { status: 'ok' };
  }
}
@Module({})
class Backend {}

export async function createApp(settings: Settings, pool: Pool, redis: Redis) {
  const app = await NestFactory.create<NestExpressApplication>(
    {
      module: Backend,
      controllers: [
        Health,
        LearnerController,
        ContentController,
        BommaController,
      ],
      providers: [
        Access,
        Identity,
        Cache,
        Records,
        { provide: Settings, useValue: settings },
        { provide: Pool, useValue: pool },
        { provide: Redis, useValue: redis },
      ],
    },
    { abortOnError: false, rawBody: true, logger: ['error', 'warn'] },
  );
  app.use(helmet());
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.useBodyParser('json', { limit: '128kb' });
  app.enableCors({
    origin: [settings.env.FRONTEND_ORIGIN!],
    allowedHeaders: ['Authorization', 'Content-Type'],
    methods: ['GET', 'PUT', 'POST'],
  });
  return app;
}

async function start() {
  const config = new Settings(process.env);
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 5000,
    statement_timeout: 5000,
  });
  pool.on('error', () => console.error('Database connection interrupted'));
  const redis = new Redis(process.env.REDIS_URL!, {
    maxRetriesPerRequest: 1,
    commandTimeout: 3000,
  });
  redis.on('error', () => console.error('Redis unavailable'));
  const app = await createApp(config, pool, redis);
  app.enableShutdownHooks();
  await app.listen(Number(process.env.PORT ?? 3001));
}
if (require.main === module) void start();
