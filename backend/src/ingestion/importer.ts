/**
 * @module ingestion/importer
 * Importador em streaming e em lotes para PostgreSQL usando Drizzle ORM
 * com idempotência nativa via `ON CONFLICT DO NOTHING`.
 */

import { sql } from 'drizzle-orm';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import type { AppDatabase } from '../db/client';
import {
  commitments,
  expensePayments,
  type NewCommitmentRow,
  type NewExpensePaymentRow,
  sourceFiles,
} from '../db/schema';
import { computeSha256 } from './manifest';
import {
  buildColumnIndex,
  makeCommitmentKey,
  normalizeCsvRow,
  type NormalizedCsvRow,
} from './normalizer';

/** Lotes dimensionados para permanecer abaixo do limite de 65.535 parâmetros do PostgreSQL. */
export const COMMITMENT_BATCH_SIZE = 1000;
export const PAYMENT_BATCH_SIZE = 2000;

export interface ImportOptions {
  csvPath: string;
  sourceUrl: string;
  releaseUrl?: string | null;
  sha256?: string;
  sizeBytes?: number;
  year?: number;
  onProgress?: (processedRows: number, insertedRows: number) => void;
}

export interface YearDatabaseTotal {
  fiscalYear: number;
  rowCount: number;
  paidAmountTotal: string;
}

export interface ImportReport {
  sourceFileId: number;
  fileName: string;
  sha256: string;
  yearFilter: number | null;
  totalRowsRead: number;
  matchingRows: number;
  commitmentsInserted: number;
  paymentsInserted: number;
  paymentsSkipped: number;
  elapsedMs: number;
  databaseTotalsByYear: YearDatabaseTotal[];
}

async function ensureCommitmentIds(
  db: AppDatabase,
  rows: NormalizedCsvRow[],
  commitmentIdCache: Map<string, number>,
): Promise<number> {
  const uniqueMissing = new Map<string, NewCommitmentRow>();
  for (const row of rows) {
    if (!commitmentIdCache.has(row.commitmentKey) && !uniqueMissing.has(row.commitmentKey)) {
      uniqueMissing.set(row.commitmentKey, row.commitment);
    }
  }

  if (uniqueMissing.size === 0) {
    return 0;
  }

  const pendingList = Array.from(uniqueMissing.entries());
  let newlyInserted = 0;

  for (let i = 0; i < pendingList.length; i += COMMITMENT_BATCH_SIZE) {
    const slice = pendingList.slice(i, i + COMMITMENT_BATCH_SIZE);
    const valuesToInsert = slice.map(([, commitment]) => commitment);

    const inserted = await db
      .insert(commitments)
      .values(valuesToInsert)
      .onConflictDoNothing({
        target: [
          commitments.commitmentYear,
          commitments.commitmentUoCode,
          commitments.commitmentNumber,
        ],
      })
      .returning({
        id: commitments.id,
        year: commitments.commitmentYear,
        uoCode: commitments.commitmentUoCode,
        number: commitments.commitmentNumber,
      });

    newlyInserted += inserted.length;
    for (const row of inserted) {
      commitmentIdCache.set(makeCommitmentKey(row.year, row.uoCode, row.number), row.id);
    }

    const unresolved = slice.filter(([key]) => !commitmentIdCache.has(key));
    if (unresolved.length > 0) {
      const tupleList = sql.join(
        unresolved.map(
          ([, c]) => sql`(${c.commitmentYear}, ${c.commitmentUoCode}, ${c.commitmentNumber})`,
        ),
        sql`, `,
      );
      const existing = await db
        .select({
          id: commitments.id,
          year: commitments.commitmentYear,
          uoCode: commitments.commitmentUoCode,
          number: commitments.commitmentNumber,
        })
        .from(commitments)
        .where(
          sql`(${commitments.commitmentYear}, ${commitments.commitmentUoCode}, ${commitments.commitmentNumber}) IN (${tupleList})`,
        );

      for (const row of existing) {
        commitmentIdCache.set(makeCommitmentKey(row.year, row.uoCode, row.number), row.id);
      }
    }
  }

  return newlyInserted;
}

async function flushBatch(
  db: AppDatabase,
  batch: NormalizedCsvRow[],
  sourceFileId: number,
  commitmentIdCache: Map<string, number>,
): Promise<{ commitmentsInserted: number; paymentsInserted: number; paymentsSkipped: number }> {
  if (batch.length === 0) {
    return { commitmentsInserted: 0, paymentsInserted: 0, paymentsSkipped: 0 };
  }

  const commitmentsInserted = await ensureCommitmentIds(db, batch, commitmentIdCache);

  const paymentValues: NewExpensePaymentRow[] = batch.map((item) => {
    const commitmentId = commitmentIdCache.get(item.commitmentKey);
    if (commitmentId === undefined) {
      throw new Error(`Falha ao resolver commitment_id para chave ${item.commitmentKey}.`);
    }
    return {
      ...item.payment,
      commitmentId,
      sourceFileId,
    };
  });

  const insertedPayments = await db
    .insert(expensePayments)
    .values(paymentValues)
    .onConflictDoNothing({ target: expensePayments.rowHash })
    .returning({ id: expensePayments.id });

  const paymentsInserted = insertedPayments.length;
  const paymentsSkipped = paymentValues.length - paymentsInserted;

  return { commitmentsInserted, paymentsInserted, paymentsSkipped };
}

async function fetchDatabaseTotalsByYear(db: AppDatabase): Promise<YearDatabaseTotal[]> {
  const rows = await db
    .select({
      fiscalYear: expensePayments.fiscalYear,
      rowCount: sql<number>`count(*)::int`,
      paidAmountTotal: sql<string>`coalesce(sum(${expensePayments.paidAmount}), 0)::text`,
    })
    .from(expensePayments)
    .groupBy(expensePayments.fiscalYear)
    .orderBy(expensePayments.fiscalYear);

  return rows;
}

/**
 * Executa a carga completa (ou filtrada por exercício) de um CSV oficial da PBH
 * para o PostgreSQL de forma idempotente e rastreável.
 */
export async function importExpensesCsv(
  db: AppDatabase,
  options: ImportOptions,
): Promise<ImportReport> {
  const startedAt = Date.now();
  const digest =
    options.sha256 && options.sizeBytes !== undefined
      ? { sha256: options.sha256, sizeBytes: options.sizeBytes }
      : await computeSha256(options.csvPath);

  const fileName = path.basename(options.csvPath);

  const [sourceRecord] = await db
    .insert(sourceFiles)
    .values({
      fileName,
      sourceUrl: options.sourceUrl,
      releaseUrl: options.releaseUrl ?? null,
      sha256: digest.sha256,
      sizeBytes: digest.sizeBytes,
      status: 'importing',
    })
    .onConflictDoUpdate({
      target: sourceFiles.sha256,
      set: {
        fileName,
        sourceUrl: options.sourceUrl,
        releaseUrl: options.releaseUrl ?? null,
        sizeBytes: digest.sizeBytes,
        status: 'importing',
        errorMessage: null,
        importedAt: new Date(),
      },
    })
    .returning({ id: sourceFiles.id });

  if (!sourceRecord) {
    throw new Error('Não foi possível registrar o arquivo de origem em source_files.');
  }

  const sourceFileId = sourceRecord.id;
  const commitmentIdCache = new Map<string, number>();

  let totalRowsRead = 0;
  let matchingRows = 0;
  let commitmentsInserted = 0;
  let paymentsInserted = 0;
  let paymentsSkipped = 0;
  let colIndex: Map<string, number> | null = null;
  let batch: NormalizedCsvRow[] = [];

  try {
    const stream = createReadStream(options.csvPath, {
      encoding: 'utf8',
      highWaterMark: 262_144,
    });
    const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });

    for await (const rawLine of rl) {
      if (!colIndex) {
        colIndex = buildColumnIndex(rawLine);
        continue;
      }

      if (!rawLine.trim()) {
        continue;
      }

      totalRowsRead += 1;
      const sourceRowNumber = totalRowsRead + 1;
      const normalized = normalizeCsvRow(rawLine, colIndex, sourceRowNumber);

      if (options.year !== undefined && normalized.fiscalYear !== options.year) {
        continue;
      }

      matchingRows += 1;
      batch.push(normalized);

      if (batch.length >= PAYMENT_BATCH_SIZE) {
        const res = await flushBatch(db, batch, sourceFileId, commitmentIdCache);
        commitmentsInserted += res.commitmentsInserted;
        paymentsInserted += res.paymentsInserted;
        paymentsSkipped += res.paymentsSkipped;
        batch = [];

        if (options.onProgress && matchingRows % 50_000 < PAYMENT_BATCH_SIZE) {
          options.onProgress(matchingRows, paymentsInserted);
        }
      }
    }

    if (batch.length > 0) {
      const res = await flushBatch(db, batch, sourceFileId, commitmentIdCache);
      commitmentsInserted += res.commitmentsInserted;
      paymentsInserted += res.paymentsInserted;
      paymentsSkipped += res.paymentsSkipped;
    }

    await db
      .update(sourceFiles)
      .set({
        rowCount: totalRowsRead,
        importedRows: paymentsInserted,
        skippedRows: paymentsSkipped,
        status: 'completed',
        errorMessage: null,
        importedAt: new Date(),
      })
      .where(sql`${sourceFiles.id} = ${sourceFileId}`);

    const databaseTotalsByYear = await fetchDatabaseTotalsByYear(db);

    return {
      sourceFileId,
      fileName,
      sha256: digest.sha256,
      yearFilter: options.year ?? null,
      totalRowsRead,
      matchingRows,
      commitmentsInserted,
      paymentsInserted,
      paymentsSkipped,
      elapsedMs: Date.now() - startedAt,
      databaseTotalsByYear,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await db
      .update(sourceFiles)
      .set({
        status: 'failed',
        errorMessage: message.slice(0, 1000),
      })
      .where(sql`${sourceFiles.id} = ${sourceFileId}`);
    throw error;
  }
}
