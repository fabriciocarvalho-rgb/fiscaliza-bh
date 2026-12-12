/**
 * @module db/database.module
 * Módulo global NestJS que disponibiliza o pool PostgreSQL (`PG_POOL`)
 * e a instância tipada do Drizzle ORM (`DRIZZLE_DB`) com encerramento gracioso.
 */

import { Global, Inject, Module, type OnModuleDestroy } from '@nestjs/common';
import type { Pool } from 'pg';
import { loadEnv } from '../config/env';
import { type AppDatabase, createDb, createDbPool } from './client';

export const PG_POOL = Symbol('PG_POOL');
export const DRIZZLE_DB = Symbol('DRIZZLE_DB');

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      useFactory: (): Pool => {
        const env = loadEnv();
        return createDbPool(env.DATABASE_URL);
      },
    },
    {
      provide: DRIZZLE_DB,
      inject: [PG_POOL],
      useFactory: (pool: Pool): AppDatabase => createDb(pool),
    },
  ],
  exports: [PG_POOL, DRIZZLE_DB],
})
export class DatabaseModule implements OnModuleDestroy {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
