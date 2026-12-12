/**
 * @module db/client
 * Fábrica de conexão PostgreSQL (`node-postgres`) e instância tipada do Drizzle ORM,
 * além do executor programático de migrações versionadas.
 */

import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import path from 'node:path';
import { Pool } from 'pg';
import * as schema from './schema';

export type AppDatabase = NodePgDatabase<typeof schema>;

/**
 * Cria um pool de conexões PostgreSQL preservando colunas `NUMERIC` como string.
 */
export function createDbPool(databaseUrl: string): Pool {
  return new Pool({ connectionString: databaseUrl });
}

/**
 * Instancia o cliente Drizzle ORM ligado ao schema completo do projeto.
 */
export function createDb(pool: Pool): AppDatabase {
  return drizzle(pool, { schema });
}

/**
 * Aplica todas as migrações SQL pendentes a partir da pasta `backend/drizzle`.
 */
export async function runMigrations(
  db: AppDatabase,
  migrationsFolder = path.resolve(__dirname, '../../drizzle'),
): Promise<void> {
  await migrate(db, { migrationsFolder });
}
