/**
 * @module modules/expenses/infrastructure/drizzle-expense-read.repository
 * Implementação PostgreSQL/Drizzle das consultas determinísticas de despesas (CQRS leve).
 * Responsável apenas por executar SQL parametrizado eficiente e devolver Read Models prontos.
 */

import type {
  ExpenseListItem,
  ExpenseMetric,
  ExpenseOrderBy,
  SupplierType,
} from '@fiscaliza-bh/shared';
import { Inject, Injectable } from '@nestjs/common';
import { inArray, sql, type SQL } from 'drizzle-orm';
import type { AppDatabase } from '../../../db/client';
import { DRIZZLE_DB } from '../../../db/database.module';
import { commitments, expensePayments, sourceFiles } from '../../../db/schema';
import type { SourceFileReadModel } from '../../metadata/domain/metadata.read-models';
import { mapSourceRowToReadModel } from '../../metadata/infrastructure/drizzle-metadata-read.repository';
import type { ExpenseFilter } from '../domain/expense-filter.vo';
import type {
  ExpenseReadRepository,
  PaginatedExpensesInput,
} from '../domain/expense-read.repository';
import type {
  AgencyRankingReadModel,
  ExpenseListPageReadModel,
  ExpenseMonthlySeriesReadModel,
  ExpenseSummaryReadModel,
  SupplierRankingReadModel,
} from '../domain/expense.read-models';
import { buildExpenseWhere, getMetricAmountSql, getMetricDateSql } from './expense-where.builder';

interface RawExpenseRow {
  id: number;
  fiscal_year: number;
  commitment_id: number;
  commitment_year: number;
  commitment_uo_code: string;
  commitment_number: string;
  commitment_date: string | null;
  committed_amount: string;
  description_masked: string;
  uo_name: string;
  ua_code: string;
  ua_name: string;
  expense_element_code: string;
  expense_element_name: string;
  funding_source_code: string | null;
  funding_source_name: string | null;
  settlement_year: number | null;
  settlement_number: string | null;
  settlement_date: string | null;
  settled_amount: string;
  settled_cancelled_amount: string;
  payment_order_year: number | null;
  payment_order_number: string | null;
  payment_date: string | null;
  paid_amount: string;
  committed_cancelled_amount: string;
  supplier_name: string | null;
  supplier_document_masked: string | null;
  supplier_type: string;
  source_file_id: number;
  source_file_name: string;
  source_url: string;
  source_row_number: number;
  [key: string]: unknown;
}

function toSupplierType(raw: string): SupplierType {
  if (raw === 'PJ' || raw === 'PF') {
    return raw;
  }
  return 'UNKNOWN';
}

function buildOrderBySql(orderBy: ExpenseOrderBy, metric: ExpenseMetric): SQL {
  const amountExpr = getMetricAmountSql(metric);

  switch (orderBy) {
    case 'date_desc':
      return sql`${expensePayments.paymentDate} DESC NULLS LAST, ${expensePayments.id} DESC`;
    case 'date_asc':
      return sql`${expensePayments.paymentDate} ASC NULLS LAST, ${expensePayments.id} ASC`;
    case 'amount_desc':
      return sql`${amountExpr} DESC, ${expensePayments.id} DESC`;
    case 'amount_asc':
      return sql`${amountExpr} ASC, ${expensePayments.id} ASC`;
    case 'id_desc':
      return sql`${expensePayments.id} DESC`;
  }
}

function mapRawRowToListItem(row: RawExpenseRow): ExpenseListItem {
  return {
    id: row.id,
    fiscalYear: row.fiscal_year,
    commitment: {
      id: row.commitment_id,
      year: row.commitment_year,
      uoCode: row.commitment_uo_code,
      number: row.commitment_number,
      date: row.commitment_date,
      committedAmount: row.committed_amount,
      descriptionMasked: row.description_masked,
      uoName: row.uo_name,
      uaCode: row.ua_code,
      uaName: row.ua_name,
      expenseElementCode: row.expense_element_code,
      expenseElementName: row.expense_element_name,
      fundingSourceCode: row.funding_source_code,
      fundingSourceName: row.funding_source_name,
    },
    settlement: {
      year: row.settlement_year,
      number: row.settlement_number,
      date: row.settlement_date,
      settledAmount: row.settled_amount,
      settledCancelledAmount: row.settled_cancelled_amount,
    },
    payment: {
      orderYear: row.payment_order_year,
      orderNumber: row.payment_order_number,
      date: row.payment_date,
      paidAmount: row.paid_amount,
      committedCancelledAmount: row.committed_cancelled_amount,
    },
    supplier: {
      name: row.supplier_name,
      documentMasked: row.supplier_document_masked,
      type: toSupplierType(row.supplier_type),
    },
    source: {
      fileId: row.source_file_id,
      fileName: row.source_file_name,
      sourceUrl: row.source_url,
      rowNumber: row.source_row_number,
    },
  };
}

@Injectable()
export class DrizzleExpenseReadRepository implements ExpenseReadRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: AppDatabase) {}

  async findPaginated(input: PaginatedExpensesInput): Promise<ExpenseListPageReadModel> {
    const whereSql = buildExpenseWhere(input.filter);
    const orderBySql = buildOrderBySql(input.orderBy, input.filter.metric);
    const offset = (input.page - 1) * input.limit;

    const [rowsResult, summaryResult] = await Promise.all([
      this.db.execute<RawExpenseRow>(sql`
        SELECT
          ${expensePayments.id}::int AS id,
          ${expensePayments.fiscalYear}::int AS fiscal_year,
          ${commitments.id}::int AS commitment_id,
          ${commitments.commitmentYear}::int AS commitment_year,
          ${commitments.commitmentUoCode} AS commitment_uo_code,
          ${commitments.commitmentNumber} AS commitment_number,
          ${commitments.commitmentDate}::text AS commitment_date,
          ${commitments.committedAmount}::numeric(19,4)::text AS committed_amount,
          ${commitments.descriptionMasked} AS description_masked,
          ${commitments.uoName} AS uo_name,
          ${commitments.uaCode} AS ua_code,
          ${commitments.uaName} AS ua_name,
          ${commitments.expenseElementCode} AS expense_element_code,
          ${commitments.expenseElementName} AS expense_element_name,
          ${commitments.fundingSourceCode} AS funding_source_code,
          ${commitments.fundingSourceName} AS funding_source_name,
          ${expensePayments.settlementYear}::int AS settlement_year,
          ${expensePayments.settlementNumber} AS settlement_number,
          ${expensePayments.settlementDate}::text AS settlement_date,
          ${expensePayments.settledAmount}::numeric(19,4)::text AS settled_amount,
          ${expensePayments.settledCancelledAmount}::numeric(19,4)::text AS settled_cancelled_amount,
          ${expensePayments.paymentOrderYear}::int AS payment_order_year,
          ${expensePayments.paymentOrderNumber} AS payment_order_number,
          ${expensePayments.paymentDate}::text AS payment_date,
          ${expensePayments.paidAmount}::numeric(19,4)::text AS paid_amount,
          ${expensePayments.committedCancelledAmount}::numeric(19,4)::text AS committed_cancelled_amount,
          ${expensePayments.supplierName} AS supplier_name,
          ${expensePayments.supplierDocumentMasked} AS supplier_document_masked,
          ${expensePayments.supplierType} AS supplier_type,
          ${sourceFiles.id}::int AS source_file_id,
          ${sourceFiles.fileName} AS source_file_name,
          ${sourceFiles.sourceUrl} AS source_url,
          ${expensePayments.sourceRowNumber}::int AS source_row_number
        FROM ${expensePayments}
        INNER JOIN ${commitments} ON ${commitments.id} = ${expensePayments.commitmentId}
        INNER JOIN ${sourceFiles} ON ${sourceFiles.id} = ${expensePayments.sourceFileId}
        WHERE ${whereSql}
        ORDER BY ${orderBySql}
        LIMIT ${input.limit}
        OFFSET ${offset}
      `),
      this.db.execute<{
        total_records: number;
        unique_commitments: number;
        paid_total: string;
        settled_total: string;
        settled_cancelled_total: string;
        committed_cancelled_total: string;
        committed_total: string;
      }>(sql`
        WITH filtered AS (
          SELECT
            ${expensePayments.commitmentId} AS commitment_id,
            ${expensePayments.paidAmount} AS paid_amount,
            ${expensePayments.settledAmount} AS settled_amount,
            ${expensePayments.settledCancelledAmount} AS settled_cancelled_amount,
            ${expensePayments.committedCancelledAmount} AS committed_cancelled_amount,
            ${commitments.committedAmount} AS committed_amount
          FROM ${expensePayments}
          INNER JOIN ${commitments} ON ${commitments.id} = ${expensePayments.commitmentId}
          WHERE ${whereSql}
        ),
        dedup_commitments AS (
          SELECT DISTINCT commitment_id, committed_amount
          FROM filtered
        )
        SELECT
          (SELECT count(*)::int FROM filtered) AS total_records,
          (SELECT count(*)::int FROM dedup_commitments) AS unique_commitments,
          (SELECT coalesce(sum(paid_amount), 0)::numeric(19,4)::text FROM filtered) AS paid_total,
          (SELECT coalesce(sum(settled_amount), 0)::numeric(19,4)::text FROM filtered) AS settled_total,
          (SELECT coalesce(sum(settled_cancelled_amount), 0)::numeric(19,4)::text FROM filtered) AS settled_cancelled_total,
          (SELECT coalesce(sum(committed_cancelled_amount), 0)::numeric(19,4)::text FROM filtered) AS committed_cancelled_total,
          (SELECT coalesce(sum(committed_amount), 0)::numeric(19,4)::text FROM dedup_commitments) AS committed_total
      `),
    ]);

    const summaryRow = summaryResult.rows[0];
    return {
      items: rowsResult.rows.map(mapRawRowToListItem),
      summary: {
        totalRecords: summaryRow?.total_records ?? 0,
        uniqueCommitments: summaryRow?.unique_commitments ?? 0,
        paidTotal: summaryRow?.paid_total ?? '0.0000',
        settledTotal: summaryRow?.settled_total ?? '0.0000',
        settledCancelledTotal: summaryRow?.settled_cancelled_total ?? '0.0000',
        committedTotal: summaryRow?.committed_total ?? '0.0000',
        committedCancelledTotal: summaryRow?.committed_cancelled_total ?? '0.0000',
      },
    };
  }

  async getSummary(filter: ExpenseFilter): Promise<ExpenseSummaryReadModel> {
    const whereSql = buildExpenseWhere(filter);

    const statsResult = await this.db.execute<{
      total_records: number;
      paid_records_count: number;
      unique_commitments: number;
      gross_paid_total: string;
      gross_settled_total: string;
      settled_cancelled_total: string;
      committed_cancelled_total: string;
      gross_committed_total: string;
      min_paid_amount: string;
      max_paid_amount: string;
      source_file_ids: number[] | null;
    }>(sql`
      WITH filtered AS (
        SELECT
          ${expensePayments.commitmentId} AS commitment_id,
          ${expensePayments.sourceFileId} AS source_file_id,
          ${expensePayments.paidAmount} AS paid_amount,
          ${expensePayments.settledAmount} AS settled_amount,
          ${expensePayments.settledCancelledAmount} AS settled_cancelled_amount,
          ${expensePayments.committedCancelledAmount} AS committed_cancelled_amount,
          ${commitments.committedAmount} AS committed_amount
        FROM ${expensePayments}
        INNER JOIN ${commitments} ON ${commitments.id} = ${expensePayments.commitmentId}
        WHERE ${whereSql}
      ),
      dedup_commitments AS (
        SELECT DISTINCT commitment_id, committed_amount
        FROM filtered
      )
      SELECT
        (SELECT count(*)::int FROM filtered) AS total_records,
        (SELECT count(*) FILTER (WHERE paid_amount > 0)::int FROM filtered) AS paid_records_count,
        (SELECT count(*)::int FROM dedup_commitments) AS unique_commitments,
        (SELECT coalesce(sum(paid_amount), 0)::numeric(19,4)::text FROM filtered) AS gross_paid_total,
        (SELECT coalesce(sum(settled_amount), 0)::numeric(19,4)::text FROM filtered) AS gross_settled_total,
        (SELECT coalesce(sum(settled_cancelled_amount), 0)::numeric(19,4)::text FROM filtered) AS settled_cancelled_total,
        (SELECT coalesce(sum(committed_cancelled_amount), 0)::numeric(19,4)::text FROM filtered) AS committed_cancelled_total,
        (SELECT coalesce(sum(committed_amount), 0)::numeric(19,4)::text FROM dedup_commitments) AS gross_committed_total,
        (SELECT coalesce(min(paid_amount) FILTER (WHERE paid_amount > 0), 0)::numeric(19,4)::text FROM filtered) AS min_paid_amount,
        (SELECT coalesce(max(paid_amount), 0)::numeric(19,4)::text FROM filtered) AS max_paid_amount,
        (SELECT array_agg(DISTINCT source_file_id ORDER BY source_file_id) FROM filtered) AS source_file_ids
    `);

    const row = statsResult.rows[0];
    const sourceIds = row?.source_file_ids ?? [];

    let sources: SourceFileReadModel[] = [];
    if (sourceIds.length > 0) {
      const sourceRows = await this.db
        .select()
        .from(sourceFiles)
        .where(inArray(sourceFiles.id, sourceIds))
        .orderBy(sourceFiles.id);
      sources = sourceRows.map(mapSourceRowToReadModel);
    }

    return {
      totalRecords: row?.total_records ?? 0,
      paidRecordsCount: row?.paid_records_count ?? 0,
      uniqueCommitments: row?.unique_commitments ?? 0,
      grossPaidTotal: row?.gross_paid_total ?? '0.0000',
      grossSettledTotal: row?.gross_settled_total ?? '0.0000',
      settledCancelledTotal: row?.settled_cancelled_total ?? '0.0000',
      grossCommittedTotal: row?.gross_committed_total ?? '0.0000',
      committedCancelledTotal: row?.committed_cancelled_total ?? '0.0000',
      minPaidAmount: row?.min_paid_amount ?? '0.0000',
      maxPaidAmount: row?.max_paid_amount ?? '0.0000',
      sources,
    };
  }

  async getMonthlyTotals(filter: ExpenseFilter): Promise<ExpenseMonthlySeriesReadModel> {
    const whereSql = buildExpenseWhere(filter);
    const dateCol = getMetricDateSql(filter.metric);

    const [monthlyResult, committedMonthlyResult, noDateResult] = await Promise.all([
      this.db.execute<{
        year: number;
        month: number;
        record_count: number;
        paid_total: string;
        settled_total: string;
      }>(sql`
        SELECT
          EXTRACT(YEAR FROM ${dateCol})::int AS year,
          EXTRACT(MONTH FROM ${dateCol})::int AS month,
          count(*)::int AS record_count,
          coalesce(sum(${expensePayments.paidAmount}), 0)::numeric(19,4)::text AS paid_total,
          coalesce(sum(${expensePayments.settledAmount}), 0)::numeric(19,4)::text AS settled_total
        FROM ${expensePayments}
        INNER JOIN ${commitments} ON ${commitments.id} = ${expensePayments.commitmentId}
        WHERE (${whereSql}) AND ${dateCol} IS NOT NULL
        GROUP BY 1, 2
        ORDER BY 1 ASC, 2 ASC
      `),
      filter.metric === 'committed_amount'
        ? this.db.execute<{
            year: number;
            month: number;
            committed_total: string;
          }>(sql`
            SELECT
              EXTRACT(YEAR FROM dedup.target_date)::int AS year,
              EXTRACT(MONTH FROM dedup.target_date)::int AS month,
              coalesce(sum(dedup.committed_amount), 0)::numeric(19,4)::text AS committed_total
            FROM (
              SELECT DISTINCT
                ${expensePayments.commitmentId} AS commitment_id,
                ${commitments.committedAmount} AS committed_amount,
                ${dateCol} AS target_date
              FROM ${expensePayments}
              INNER JOIN ${commitments} ON ${commitments.id} = ${expensePayments.commitmentId}
              WHERE (${whereSql}) AND ${dateCol} IS NOT NULL
            ) dedup
            GROUP BY 1, 2
            ORDER BY 1 ASC, 2 ASC
          `)
        : Promise.resolve({
            rows: [] as Array<{ year: number; month: number; committed_total: string }>,
          }),
      this.db.execute<{
        without_date_count: number;
        without_date_paid: string;
        without_date_settled: string;
        without_date_committed: string;
      }>(sql`
        WITH no_date AS (
          SELECT
            ${expensePayments.commitmentId} AS commitment_id,
            ${expensePayments.paidAmount} AS paid_amount,
            ${expensePayments.settledAmount} AS settled_amount,
            ${commitments.committedAmount} AS committed_amount
          FROM ${expensePayments}
          INNER JOIN ${commitments} ON ${commitments.id} = ${expensePayments.commitmentId}
          WHERE (${whereSql}) AND ${dateCol} IS NULL
        ),
        dedup_no_date AS (
          SELECT DISTINCT commitment_id, committed_amount
          FROM no_date
        )
        SELECT
          (SELECT count(*)::int FROM no_date) AS without_date_count,
          (SELECT coalesce(sum(paid_amount), 0)::numeric(19,4)::text FROM no_date) AS without_date_paid,
          (SELECT coalesce(sum(settled_amount), 0)::numeric(19,4)::text FROM no_date) AS without_date_settled,
          (SELECT coalesce(sum(committed_amount), 0)::numeric(19,4)::text FROM dedup_no_date) AS without_date_committed
      `),
    ]);

    const committedByMonth = new Map<string, string>();
    for (const row of committedMonthlyResult.rows) {
      committedByMonth.set(`${row.year}-${row.month}`, row.committed_total);
    }

    const noDateRow = noDateResult.rows[0];
    let withoutDateAmount = noDateRow?.without_date_paid ?? '0.0000';
    if (filter.metric === 'settled_amount') {
      withoutDateAmount = noDateRow?.without_date_settled ?? '0.0000';
    } else if (filter.metric === 'committed_amount') {
      withoutDateAmount = noDateRow?.without_date_committed ?? '0.0000';
    }

    return {
      months: monthlyResult.rows.map((row) => ({
        year: row.year,
        month: row.month,
        recordCount: row.record_count,
        paidTotal: row.paid_total,
        settledTotal: row.settled_total,
        committedTotal: committedByMonth.get(`${row.year}-${row.month}`) ?? '0.0000',
      })),
      withoutDate: {
        count: noDateRow?.without_date_count ?? 0,
        amount: withoutDateAmount,
      },
    };
  }

  async getAgencyTotals(filter: ExpenseFilter, limit: number): Promise<AgencyRankingReadModel> {
    const whereSql = buildExpenseWhere(filter);

    let metricColumnSql = sql`a.paid_total`;
    if (filter.metric === 'settled_amount') {
      metricColumnSql = sql`a.settled_total`;
    } else if (filter.metric === 'committed_amount') {
      metricColumnSql = sql`a.committed_total`;
    }

    const result = await this.db.execute<{
      uo_name: string;
      uo_name_normalized: string;
      uo_codes: string[];
      record_count: number;
      unique_commitments: number;
      paid_total: string;
      settled_total: string;
      committed_total: string;
      global_metric_total: string;
    }>(sql`
      WITH filtered AS (
        SELECT
          ${commitments.uoNameNormalized} AS uo_name_normalized,
          ${commitments.uoName} AS uo_name,
          ${commitments.uoCode} AS uo_code,
          ${expensePayments.commitmentId} AS commitment_id,
          ${expensePayments.paidAmount} AS paid_amount,
          ${expensePayments.settledAmount} AS settled_amount,
          ${commitments.committedAmount} AS committed_amount
        FROM ${expensePayments}
        INNER JOIN ${commitments} ON ${commitments.id} = ${expensePayments.commitmentId}
        WHERE ${whereSql}
      ),
      agency_payments AS (
        SELECT
          uo_name_normalized,
          max(uo_name) AS uo_name,
          array_agg(DISTINCT uo_code ORDER BY uo_code) AS uo_codes,
          count(*)::int AS record_count,
          count(DISTINCT commitment_id)::int AS unique_commitments,
          coalesce(sum(paid_amount), 0)::numeric(19,4) AS paid_total,
          coalesce(sum(settled_amount), 0)::numeric(19,4) AS settled_total
        FROM filtered
        GROUP BY uo_name_normalized
      ),
      agency_commitments AS (
        SELECT
          uo_name_normalized,
          coalesce(sum(committed_amount), 0)::numeric(19,4) AS committed_total
        FROM (
          SELECT DISTINCT uo_name_normalized, commitment_id, committed_amount
          FROM filtered
        ) dedup
        GROUP BY uo_name_normalized
      ),
      combined AS (
        SELECT
          ap.uo_name,
          ap.uo_name_normalized,
          ap.uo_codes,
          ap.record_count,
          ap.unique_commitments,
          ap.paid_total,
          ap.settled_total,
          coalesce(ac.committed_total, 0)::numeric(19,4) AS committed_total
        FROM agency_payments ap
        LEFT JOIN agency_commitments ac ON ac.uo_name_normalized = ap.uo_name_normalized
      )
      SELECT
        a.uo_name,
        a.uo_name_normalized,
        a.uo_codes,
        a.record_count,
        a.unique_commitments,
        a.paid_total::text AS paid_total,
        a.settled_total::text AS settled_total,
        a.committed_total::text AS committed_total,
        sum(${metricColumnSql}) OVER ()::numeric(19,4)::text AS global_metric_total
      FROM combined a
      ORDER BY ${metricColumnSql} DESC, a.record_count DESC, a.uo_name_normalized ASC
      LIMIT ${limit}
    `);

    return {
      totalAmount: result.rows[0]?.global_metric_total ?? '0.0000',
      items: result.rows.map((row) => ({
        uoName: row.uo_name,
        uoNameNormalized: row.uo_name_normalized,
        uoCodes: row.uo_codes,
        recordCount: row.record_count,
        uniqueCommitments: row.unique_commitments,
        paidTotal: row.paid_total,
        settledTotal: row.settled_total,
        committedTotal: row.committed_total,
      })),
    };
  }

  async getSupplierTotals(filter: ExpenseFilter, limit: number): Promise<SupplierRankingReadModel> {
    const whereSql = buildExpenseWhere(filter);

    let metricColumnSql = sql`s.paid_total`;
    if (filter.metric === 'settled_amount') {
      metricColumnSql = sql`s.settled_total`;
    } else if (filter.metric === 'committed_amount') {
      metricColumnSql = sql`s.committed_total`;
    }

    const result = await this.db.execute<{
      supplier_name: string | null;
      supplier_document_masked: string | null;
      supplier_type: string;
      record_count: number;
      unique_commitments: number;
      paid_total: string;
      settled_total: string;
      committed_total: string;
      global_metric_total: string;
    }>(sql`
      WITH filtered AS (
        SELECT
          coalesce(${expensePayments.supplierDocument}, ${expensePayments.supplierNameNormalized}, '__SEM_CREDOR__') AS supplier_key,
          ${expensePayments.supplierType} AS supplier_type,
          ${expensePayments.supplierName} AS supplier_name,
          ${expensePayments.supplierDocumentMasked} AS supplier_document_masked,
          ${expensePayments.commitmentId} AS commitment_id,
          ${expensePayments.paidAmount} AS paid_amount,
          ${expensePayments.settledAmount} AS settled_amount,
          ${commitments.committedAmount} AS committed_amount
        FROM ${expensePayments}
        INNER JOIN ${commitments} ON ${commitments.id} = ${expensePayments.commitmentId}
        WHERE ${whereSql}
      ),
      supplier_payments AS (
        SELECT
          supplier_key,
          supplier_type,
          max(supplier_name) AS supplier_name,
          max(supplier_document_masked) AS supplier_document_masked,
          count(*)::int AS record_count,
          count(DISTINCT commitment_id)::int AS unique_commitments,
          coalesce(sum(paid_amount), 0)::numeric(19,4) AS paid_total,
          coalesce(sum(settled_amount), 0)::numeric(19,4) AS settled_total
        FROM filtered
        GROUP BY supplier_key, supplier_type
      ),
      supplier_commitments AS (
        SELECT
          supplier_key,
          supplier_type,
          coalesce(sum(committed_amount), 0)::numeric(19,4) AS committed_total
        FROM (
          SELECT DISTINCT supplier_key, supplier_type, commitment_id, committed_amount
          FROM filtered
        ) dedup
        GROUP BY supplier_key, supplier_type
      ),
      combined AS (
        SELECT
          sp.supplier_name,
          sp.supplier_document_masked,
          sp.supplier_type,
          sp.record_count,
          sp.unique_commitments,
          sp.paid_total,
          sp.settled_total,
          coalesce(sc.committed_total, 0)::numeric(19,4) AS committed_total
        FROM supplier_payments sp
        LEFT JOIN supplier_commitments sc
          ON sc.supplier_key = sp.supplier_key AND sc.supplier_type = sp.supplier_type
      )
      SELECT
        s.supplier_name,
        s.supplier_document_masked,
        s.supplier_type,
        s.record_count,
        s.unique_commitments,
        s.paid_total::text AS paid_total,
        s.settled_total::text AS settled_total,
        s.committed_total::text AS committed_total,
        sum(${metricColumnSql}) OVER ()::numeric(19,4)::text AS global_metric_total
      FROM combined s
      ORDER BY ${metricColumnSql} DESC, s.record_count DESC, s.supplier_name ASC NULLS LAST
      LIMIT ${limit}
    `);

    return {
      totalAmount: result.rows[0]?.global_metric_total ?? '0.0000',
      items: result.rows.map((row) => ({
        supplierName: row.supplier_name,
        supplierDocumentMasked: row.supplier_document_masked,
        supplierType: toSupplierType(row.supplier_type),
        recordCount: row.record_count,
        uniqueCommitments: row.unique_commitments,
        paidTotal: row.paid_total,
        settledTotal: row.settled_total,
        committedTotal: row.committed_total,
      })),
    };
  }
}
