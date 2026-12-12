/**
 * @module tests/integration/importer
 * Testes de integração contra PostgreSQL 17 real validando migrações,
 * deduplicação de empenhos, precisão decimal, LGPD, idempotência e filtro por exercício.
 */

import { sql } from 'drizzle-orm';
import path from 'node:path';
import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type AppDatabase, createDb, createDbPool, runMigrations } from '../../src/db/client';
import { commitments, expensePayments, sourceFiles } from '../../src/db/schema';
import { importExpensesCsv } from '../../src/ingestion/importer';

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://fiscaliza:fiscaliza@localhost:5432/fiscaliza_test';
const FIXTURE_CSV = path.resolve(__dirname, '../fixtures/expenses-sample.csv');
const MIGRATIONS_DIR = path.resolve(__dirname, '../../drizzle');

describe('ingestion/importer (PostgreSQL integration)', () => {
  let pool: Pool;
  let db: AppDatabase;

  beforeAll(async () => {
    pool = createDbPool(TEST_DATABASE_URL);
    db = createDb(pool);
    await runMigrations(db, MIGRATIONS_DIR);
  });

  beforeEach(async () => {
    await db.execute(
      sql`TRUNCATE TABLE expense_payments, commitments, source_files RESTART IDENTITY CASCADE`,
    );
  });

  afterAll(async () => {
    await pool.end();
  });

  it('importa fixture preservando precisão decimal, deduplicação de empenho, fontes 2022/2025 e LGPD', async () => {
    const report = await importExpensesCsv(db, {
      csvPath: FIXTURE_CSV,
      sourceUrl: 'https://dados.pbh.gov.br/fixture.csv',
    });

    expect(report.totalRowsRead).toBe(8);
    expect(report.matchingRows).toBe(8);
    expect(report.commitmentsInserted).toBe(5);
    expect(report.paymentsInserted).toBe(8);
    expect(report.paymentsSkipped).toBe(0);

    // Soma de empenhos não pode inflar (1500 + 500 + 1000 + 2138.43 + 800 = 5938.4300)
    const [commitmentTotals] = await db
      .select({
        count: sql<number>`count(*)::int`,
        sumCommitted: sql<string>`sum(${commitments.committedAmount})::text`,
      })
      .from(commitments);

    expect(commitmentTotals?.count).toBe(5);
    expect(commitmentTotals?.sumCommitted).toBe('5938.4300');

    // Soma de pagamentos por exercício bate até a quarta casa decimal
    expect(report.databaseTotalsByYear).toEqual([
      { fiscalYear: 2022, rowCount: 2, paidAmountTotal: '2000.0000' },
      { fiscalYear: 2025, rowCount: 5, paidAmountTotal: '1003.2300' },
      { fiscalYear: 2026, rowCount: 1, paidAmountTotal: '123.6000' },
    ]);

    // Confere registro de 2022 com aspas não fechadas e fonte legada unificada
    const [rowSumob] = await db
      .select()
      .from(commitments)
      .where(sql`${commitments.commitmentUoCode} = '3302'`);

    expect(rowSumob?.descriptionRaw).toBe(
      '"Custeio com aspas nao fechadas de material de limpeza na SUMOB',
    );
    expect(rowSumob?.fundingSourceName).toBe('APLICACAO DA RECEITA');

    // Confere mascaramento LGPD de CPF no texto do empenho e no documento do pagamento
    const [rowSaude] = await db
      .select()
      .from(commitments)
      .where(sql`${commitments.commitmentUoCode} = '2302'`);

    expect(rowSaude?.descriptionMasked).toBe(
      'DEPÓSITO JUDICIAL PARA MEDICAMENTOS - CPF: ***.453.986-**.',
    );

    const pfPayments = await db
      .select()
      .from(expensePayments)
      .where(sql`${expensePayments.supplierType} = 'PF'`);

    expect(pfPayments).toHaveLength(2);
    expect(pfPayments[0]?.supplierDocumentMasked).toBe('***.453.986-**');

    const [source] = await db.select().from(sourceFiles);
    expect(source?.status).toBe('completed');
    expect(source?.importedRows).toBe(8);
  });

  it('garante idempotência ao reimportar o mesmo arquivo sem duplicar empenhos nem pagamentos', async () => {
    const firstRun = await importExpensesCsv(db, {
      csvPath: FIXTURE_CSV,
      sourceUrl: 'https://dados.pbh.gov.br/fixture.csv',
    });
    expect(firstRun.paymentsInserted).toBe(8);

    const secondRun = await importExpensesCsv(db, {
      csvPath: FIXTURE_CSV,
      sourceUrl: 'https://dados.pbh.gov.br/fixture.csv',
    });

    expect(secondRun.commitmentsInserted).toBe(0);
    expect(secondRun.paymentsInserted).toBe(0);
    expect(secondRun.paymentsSkipped).toBe(8);
    expect(secondRun.databaseTotalsByYear).toEqual(firstRun.databaseTotalsByYear);
  });

  it('filtra importação quando year é informado sem carregar outros exercícios', async () => {
    const report2025 = await importExpensesCsv(db, {
      csvPath: FIXTURE_CSV,
      sourceUrl: 'https://dados.pbh.gov.br/fixture.csv',
      year: 2025,
    });

    expect(report2025.totalRowsRead).toBe(8);
    expect(report2025.matchingRows).toBe(5);
    expect(report2025.paymentsInserted).toBe(5);
    expect(report2025.databaseTotalsByYear).toEqual([
      { fiscalYear: 2025, rowCount: 5, paidAmountTotal: '1003.2300' },
    ]);
  });
});
