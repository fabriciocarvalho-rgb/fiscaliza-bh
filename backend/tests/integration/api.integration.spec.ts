/**
 * @module tests/integration/api
 * Testes de integração HTTP completos (NestJS + ZodValidationPipe + DomainErrorFilter + PostgreSQL 17)
 * validando contratos `@fiscaliza-bh/shared`, paginação `page`/`limit`, deduplicação contábil e LGPD.
 */

import 'reflect-metadata';
import {
  ExpenseByAgencyResponseSchema,
  ExpenseByMonthResponseSchema,
  ExpenseBySupplierResponseSchema,
  ExpenseListResponseSchema,
  ExpenseSummaryResponseSchema,
  HealthResponseSchema,
  MetadataResponseSchema,
  SourcesResponseSchema,
} from '@fiscaliza-bh/shared';
import type { INestApplication } from '@nestjs/common';
import type { OpenAPIObject } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import { sql } from 'drizzle-orm';
import type { Server } from 'node:http';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { type AppDatabase, createDb, createDbPool, runMigrations } from '../../src/db/client';
import { DRIZZLE_DB, PG_POOL } from '../../src/db/database.module';
import { importExpensesCsv } from '../../src/ingestion/importer';

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://fiscaliza:fiscaliza@localhost:5432/fiscaliza_test';
const FIXTURE_CSV = path.resolve(__dirname, '../fixtures/expenses-sample.csv');
const MIGRATIONS_DIR = path.resolve(__dirname, '../../drizzle');

describe('API determinística (PostgreSQL integration)', () => {
  let app: INestApplication | undefined;
  let server: Server;
  let openApiDoc: OpenAPIObject;

  beforeAll(async () => {
    const pool = createDbPool(TEST_DATABASE_URL);
    const db: AppDatabase = createDb(pool);
    await runMigrations(db, MIGRATIONS_DIR);
    await db.execute(
      sql`TRUNCATE TABLE expense_payments, commitments, source_files RESTART IDENTITY CASCADE`,
    );
    await importExpensesCsv(db, {
      csvPath: FIXTURE_CSV,
      sourceUrl: 'https://dados.pbh.gov.br/fixture.csv',
    });

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PG_POOL)
      .useValue(pool)
      .overrideProvider(DRIZZLE_DB)
      .useValue(db)
      .compile();

    app = moduleRef.createNestApplication();
    openApiDoc = configureApp(app);
    await app.init();
    server = app.getHttpServer() as Server;
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('expõe /health com versão 0.2.0 e publica rotas e parâmetros no OpenAPI', async () => {
    const res = await request(server).get('/health').expect(200);
    expect(HealthResponseSchema.parse(res.body)).toEqual({
      status: 'ok',
      version: '0.2.0',
    });

    const paths = Object.keys(openApiDoc.paths);
    expect(paths).toEqual(
      expect.arrayContaining([
        '/health',
        '/api/metadata',
        '/api/sources',
        '/api/expenses',
        '/api/expenses/summary',
        '/api/expenses/by-month',
        '/api/expenses/by-agency',
        '/api/expenses/by-supplier',
      ]),
    );

    const listParameters = openApiDoc.paths['/api/expenses']?.get?.parameters ?? [];
    const paramNames = listParameters.map((param) => ('name' in param ? param.name : ''));
    expect(paramNames).toEqual(
      expect.arrayContaining(['page', 'limit', 'year', 'years', 'orderBy', 'metric']),
    );
  });

  it('retorna fontes oficiais em GET /api/sources e metadados multi-exercício em GET /api/metadata', async () => {
    const sourcesRes = await request(server).get('/api/sources').expect(200);
    const sources = SourcesResponseSchema.parse(sourcesRes.body);
    expect(sources.items).toHaveLength(1);
    expect(sources.items[0]?.rowCount).toBe(8);

    const metadataRes = await request(server).get('/api/metadata').expect(200);
    const metadata = MetadataResponseSchema.parse(metadataRes.body);
    expect(metadata.availableYears).toEqual([2022, 2025, 2026]);
    expect(metadata.totalPayments).toBe(8);
    expect(metadata.totalCommitments).toBe(5);
    expect(metadata.totalsByYear).toMatchObject([
      { fiscalYear: 2022, paymentCount: 2, paidTotal: '2000.0000', committedTotal: '2000.0000' },
      { fiscalYear: 2025, paymentCount: 5, paidTotal: '1003.2300', committedTotal: '3938.4300' },
      { fiscalYear: 2026, paymentCount: 1, paidTotal: '123.6000', committedTotal: '2138.4300' },
    ]);
  });

  it('pagina todos os registros com page/limit em GET /api/expenses sem repetir, sem omitir e sem vazar CPF cru', async () => {
    const collectedIds: number[] = [];
    const collectedPaymentDates: Array<string | null> = [];
    let rawPayloads = '';

    const pageExpectations = [
      { page: 1, count: 3, hasPreviousPage: false, hasNextPage: true },
      { page: 2, count: 3, hasPreviousPage: true, hasNextPage: true },
      { page: 3, count: 2, hasPreviousPage: true, hasNextPage: false },
    ];

    for (const expected of pageExpectations) {
      const res = await request(server)
        .get('/api/expenses')
        .query({ page: expected.page, limit: 3, orderBy: 'date_desc' })
        .expect(200);

      rawPayloads += JSON.stringify(res.body);
      const parsed = ExpenseListResponseSchema.parse(res.body);

      expect(parsed.items).toHaveLength(expected.count);
      expect(parsed.pageInfo).toEqual({
        page: expected.page,
        limit: 3,
        totalRecords: 8,
        totalPages: 3,
        hasPreviousPage: expected.hasPreviousPage,
        hasNextPage: expected.hasNextPage,
      });
      expect(parsed.summary.totalRecords).toBe(8);
      expect(parsed.summary.uniqueCommitments).toBe(5);

      for (const item of parsed.items) {
        collectedIds.push(item.id);
        collectedPaymentDates.push(item.payment.date);
      }
    }

    expect(collectedIds).toHaveLength(8);
    expect(new Set(collectedIds).size).toBe(8);
    // Registro sem pagamento deve aparecer por último quando ordenado por date_desc (NULLS LAST).
    expect(collectedPaymentDates[collectedPaymentDates.length - 1]).toBeNull();

    // Garantia LGPD (RNF05): nenhum CPF completo nem campo descriptionRaw no payload HTTP.
    expect(rawPayloads).not.toContain('26945398668');
    expect(rawPayloads).not.toContain('269.453.986-68');
    expect(rawPayloads).not.toContain('descriptionRaw');

    const amountDescRes = await request(server)
      .get('/api/expenses')
      .query({ page: 1, limit: 2, orderBy: 'amount_desc' })
      .expect(200);
    const amountDesc = ExpenseListResponseSchema.parse(amountDescRes.body);
    expect(amountDesc.items.map((item) => item.payment.paidAmount)).toEqual([
      '1500.0000',
      '500.0000',
    ]);
  });

  it('calcula resumo financeiro exato com deduplicação, líquidos e filtros em GET /api/expenses/summary', async () => {
    const fullRes = await request(server).get('/api/expenses/summary').expect(200);
    const fullSummary = ExpenseSummaryResponseSchema.parse(fullRes.body);
    expect(fullSummary.totalRecords).toBe(8);
    expect(fullSummary.uniqueCommitments).toBe(5);
    expect(fullSummary.grossCommittedTotal).toBe('5938.4300');
    expect(fullSummary.netCommittedTotal).toBe('4384.6100');
    expect(fullSummary.grossPaidTotal).toBe('3126.8300');

    const year2025Res = await request(server)
      .get('/api/expenses/summary')
      .query({ year: 2025 })
      .expect(200);
    const year2025 = ExpenseSummaryResponseSchema.parse(year2025Res.body);
    expect(year2025.grossPaidTotal).toBe('1003.2300');

    const multiYearRes = await request(server)
      .get('/api/expenses/summary')
      .query({ years: '2025,2026' })
      .expect(200);
    const multiYear = ExpenseSummaryResponseSchema.parse(multiYearRes.body);
    expect(multiYear.grossPaidTotal).toBe('1126.8300');

    const agencyFilteredRes = await request(server)
      .get('/api/expenses/summary')
      .query({ agency: 'Meio Ambiente' })
      .expect(200);
    const agencyFiltered = ExpenseSummaryResponseSchema.parse(agencyFilteredRes.body);
    expect(agencyFiltered.grossPaidTotal).toBe('1000.0000');
    expect(agencyFiltered.grossCommittedTotal).toBe('1000.0000');

    const supplierAndTextRes = await request(server)
      .get('/api/expenses/summary')
      .query({ supplier: 'Joao Natalino', q: 'medicamentos' })
      .expect(200);
    const supplierAndText = ExpenseSummaryResponseSchema.parse(supplierAndTextRes.body);
    expect(supplierAndText.totalRecords).toBe(2);
    expect(supplierAndText.grossPaidTotal).toBe('126.8300');
  });

  it('retorna série mensal, ranking por órgão e ranking por credor com LGPD preservada', async () => {
    const monthRes = await request(server).get('/api/expenses/by-month').expect(200);
    const byMonth = ExpenseByMonthResponseSchema.parse(monthRes.body);
    expect(byMonth.withoutDateCount).toBe(1);
    expect(byMonth.items.map((item) => item.label)).toEqual([
      '2022-03',
      '2022-04',
      '2025-02',
      '2025-04',
      '2025-06',
      '2025-12',
      '2026-05',
    ]);
    expect(byMonth.items[byMonth.items.length - 1]?.cumulativePaidTotal).toBe('3126.8300');

    const agencyRes = await request(server).get('/api/expenses/by-agency').expect(200);
    const byAgency = ExpenseByAgencyResponseSchema.parse(agencyRes.body);
    expect(byAgency.totalAmount).toBe('3126.8300');
    expect(byAgency.items[0]?.uoName).toBe('SECRETARIA MUNICIPAL DE EDUCAÇÃO');
    const shareSum = byAgency.items.reduce((acc, item) => acc + Number(item.sharePercent), 0);
    expect(shareSum).toBeCloseTo(100, 1);

    const supplierRes = await request(server).get('/api/expenses/by-supplier').expect(200);
    const bySupplier = ExpenseBySupplierResponseSchema.parse(supplierRes.body);
    const bodyText = JSON.stringify(bySupplier);
    expect(bodyText).not.toContain('26945398668');
    const pfSupplier = bySupplier.items.find((item) => item.supplierType === 'PF');
    expect(pfSupplier?.supplierDocumentMasked).toBe('***.453.986-**');
  });

  it('rejeita parâmetros inválidos, datas inexistentes, intervalos invertidos e busca por CPF com HTTP 400', async () => {
    await request(server).get('/api/expenses').query({ year: 1999 }).expect(400);
    await request(server).get('/api/expenses').query({ page: 0 }).expect(400);
    await request(server).get('/api/expenses').query({ metric: 'foo' }).expect(400);
    await request(server)
      .get('/api/expenses/summary')
      .query({ dateFrom: '2025-02-30' })
      .expect(400);
    await request(server)
      .get('/api/expenses/summary')
      .query({ dateFrom: '2025-12-31', dateTo: '2025-01-01' })
      .expect(400);
    await request(server)
      .get('/api/expenses/summary')
      .query({ minAmount: '500.00', maxAmount: '100.00' })
      .expect(400);
    await request(server)
      .get('/api/expenses/summary')
      .query({ supplier: '26945398668' })
      .expect(400);
  });
});
