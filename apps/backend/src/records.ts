import {
  Body,
  ConflictException,
  Controller,
  Get,
  Injectable,
  NotFoundException,
  Param,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Pool } from 'pg';
import { z } from 'zod';
import { Access, LearnerRequest, parse } from './security';

const count = z.int().nonnegative();
const ids = z
  .array(z.string().regex(/^q[0-9]+$/))
  .max(2000)
  .refine((a) => new Set(a).size === a.length);
const topic = z
  .strictObject({
    attempts: count,
    correctFirstAttempt: count,
    answeredIds: ids,
    retryIds: ids,
  })
  .refine((t) => {
    const answered = new Set(t.answeredIds);
    return (
      t.attempts >= answered.size &&
      t.correctFirstAttempt <= answered.size &&
      t.retryIds.every((id) => answered.has(id))
    );
  });
const schemas = {
  progress: z.strictObject({
    version: z.literal(1),
    topics: z.record(z.string().regex(/^[1-4]:[A-Za-z0-9-]{1,120}$/), topic),
  }),
  'exam-stats': z
    .strictObject({ totalAppeared: count, correct: count, incorrectIds: ids })
    .refine((t) => t.correct + t.incorrectIds.length <= t.totalAppeared),
  memory: z.strictObject({
    notes: z.array(z.string().trim().min(1).max(500)).max(20),
  }),
};
function checkedKind(kind: string) {
  if (!Object.hasOwn(schemas, kind)) throw new NotFoundException();
  return kind as keyof typeof schemas;
}

@Injectable()
export class Records {
  constructor(private pool: Pool) {}
  async onModuleDestroy() {
    await this.pool.end();
  }
  async execute(
    learner: string,
    kind: string,
    write?: { revision: number; data: unknown },
  ) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.learner',$1,true)", [learner]);
      const key = [learner, 'CLF-C02', kind];
      const fields = 'revision, data, updated_at AS "updatedAt"';
      const where = 'learner=$1 AND certification=$2 AND kind=$3';
      // A create must never overwrite another device's first save.
      const result = !write
        ? await client.query(
            'SELECT ' + fields + ' FROM learner_records WHERE ' + where,
            key,
          )
        : write.revision === 0
          ? await client.query(
              'INSERT INTO learner_records(learner,certification,kind,data,revision) VALUES ($1,$2,$3,$4,1) ON CONFLICT DO NOTHING RETURNING ' +
                fields,
              [...key, JSON.stringify(write.data)],
            )
          : await client.query(
              'UPDATE learner_records SET revision=revision+1, data=$4, updated_at=now() WHERE ' +
                where +
                ' AND revision=$5 RETURNING ' +
                fields,
              [...key, JSON.stringify(write.data), write.revision],
            );
      if (write && !result.rows.length)
        throw new ConflictException('Read the current revision before saving');
      await client.query('COMMIT');
      return result.rows[0] ?? { revision: 0, data: null, updatedAt: null };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
@Controller('v1/me/CLF-C02')
@UseGuards(Access)
export class LearnerController {
  constructor(private records: Records) {}
  @Get(':kind')
  read(@Req() req: LearnerRequest, @Param('kind') kind: string) {
    return this.records.execute(req.learner, checkedKind(kind));
  }
  @Put(':kind')
  save(
    @Req() req: LearnerRequest,
    @Param('kind') kind: string,
    @Body() body: unknown,
  ) {
    const data = schemas[checkedKind(kind)];
    const input = parse(
      z.strictObject({ revision: z.int().min(0).max(2147483646), data }),
      body,
    );
    return this.records.execute(req.learner, kind, input);
  }
}
