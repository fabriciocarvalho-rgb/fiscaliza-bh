/**
 * @module scripts/migrate-db
 * Aplica as migrações SQL versionadas em `backend/drizzle/` no banco configurado por `DATABASE_URL`.
 */

import path from 'node:path';
import { loadEnv } from '../backend/src/config/env';
import { createDb, createDbPool, runMigrations } from '../backend/src/db/client';

const REPO_ROOT = path.resolve(__dirname, '..');
const MIGRATIONS_DIR = path.join(REPO_ROOT, 'backend', 'drizzle');

async function main(): Promise<number> {
  const env = loadEnv();
  const pool = createDbPool(env.DATABASE_URL);
  const db = createDb(pool);

  try {
    console.log(`Aplicando migrações de ${MIGRATIONS_DIR}...`);
    await runMigrations(db, MIGRATIONS_DIR);
    console.log('Migrações aplicadas com sucesso.');
    return 0;
  } finally {
    await pool.end();
  }
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
