/**
 * @module scripts/import-data
 * CLI para importar o CSV oficial consolidado da PBH no PostgreSQL via Drizzle ORM.
 *
 * Exemplos:
 *   npm run db:import
 *   npm run db:import -- --year 2025
 */

import path from 'node:path';
import { loadEnv } from '../backend/src/config/env';
import { createDb, createDbPool, runMigrations } from '../backend/src/db/client';
import { importExpensesCsv } from '../backend/src/ingestion/importer';
import { loadManifest, verifyLocalFile } from '../backend/src/ingestion/manifest';

const REPO_ROOT = path.resolve(__dirname, '..');
const DEFAULT_MANIFEST = path.join(REPO_ROOT, 'data', 'manifests', 'pbh-expenses.json');
const DEFAULT_RAW_DIR = path.join(REPO_ROOT, 'data', 'raw');
const MIGRATIONS_DIR = path.join(REPO_ROOT, 'backend', 'drizzle');

interface CliOptions {
  manifestPath: string;
  csvPath: string | null;
  year: number | undefined;
  skipVerify: boolean;
}

function parseArgs(argv: string[]): CliOptions {
  let manifestPath = DEFAULT_MANIFEST;
  let csvPath: string | null = null;
  let year: number | undefined;
  let skipVerify = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--skip-verify') {
      skipVerify = true;
    } else if (arg === '--manifest' && argv[i + 1]) {
      manifestPath = path.resolve(argv[i + 1] ?? DEFAULT_MANIFEST);
      i += 1;
    } else if (arg === '--csv' && argv[i + 1]) {
      csvPath = path.resolve(argv[i + 1] ?? '');
      i += 1;
    } else if (arg === '--year' && argv[i + 1]) {
      const parsed = Number(argv[i + 1]);
      if (!Number.isInteger(parsed) || parsed < 2000) {
        throw new Error(`Exercício inválido em --year: ${argv[i + 1] ?? ''}`);
      }
      year = parsed;
      i += 1;
    }
  }

  return { manifestPath, csvPath, year, skipVerify };
}

async function main(): Promise<number> {
  const options = parseArgs(process.argv.slice(2));
  const manifest = await loadManifest(options.manifestPath);
  const primaryEntry = manifest.files.find((entry) => entry.role === 'primary_data');
  if (!primaryEntry) {
    throw new Error('Manifesto não contém arquivo primário (role = primary_data).');
  }

  const csvPath = options.csvPath ?? path.join(DEFAULT_RAW_DIR, primaryEntry.file_name);

  if (!options.skipVerify && !options.csvPath) {
    const verification = await verifyLocalFile(primaryEntry, DEFAULT_RAW_DIR);
    if (!verification.ok) {
      console.error(`[FAIL] ${verification.message}`);
      console.error('Execute "npm run data:download" antes da importação.');
      return 1;
    }
    console.log(`[OK]   ${primaryEntry.file_name}: ${verification.message}`);
  }

  const env = loadEnv();
  const pool = createDbPool(env.DATABASE_URL);
  const db = createDb(pool);

  try {
    await runMigrations(db, MIGRATIONS_DIR);
    console.log(
      `Iniciando importação${options.year ? ` (apenas exercício ${options.year})` : ' completa (todos os exercícios)'}...`,
    );

    const report = await importExpensesCsv(db, {
      csvPath,
      sourceUrl: primaryEntry.source_url,
      releaseUrl: primaryEntry.release_url,
      sha256: !options.csvPath ? primaryEntry.sha256 : undefined,
      sizeBytes: !options.csvPath ? primaryEntry.size_bytes : undefined,
      year: options.year,
      onProgress: (processed, inserted) => {
        console.log(
          `  ... ${processed.toLocaleString('en-US')} linhas processadas (${inserted.toLocaleString('en-US')} inseridas)`,
        );
      },
    });

    console.log('\nImportação concluída:');
    console.log(`  Arquivo (source_file_id=${report.sourceFileId}): ${report.fileName}`);
    console.log(`  Linhas lidas no CSV: ${report.totalRowsRead.toLocaleString('en-US')}`);
    console.log(`  Linhas elegíveis:    ${report.matchingRows.toLocaleString('en-US')}`);
    console.log(`  Empenhos inseridos:  ${report.commitmentsInserted.toLocaleString('en-US')}`);
    console.log(`  Pagamentos inseridos:${report.paymentsInserted.toLocaleString('en-US')}`);
    console.log(`  Pagamentos ignorados:${report.paymentsSkipped.toLocaleString('en-US')}`);
    console.log(`  Tempo total:         ${(report.elapsedMs / 1000).toFixed(1)} s`);
    console.log('\nTotais confirmados no PostgreSQL por exercício:');
    for (const row of report.databaseTotalsByYear) {
      console.log(
        `  ${row.fiscalYear}: ${row.rowCount.toLocaleString('en-US').padStart(7)} linhas | pago (OP) = ${row.paidAmountTotal}`,
      );
    }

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
