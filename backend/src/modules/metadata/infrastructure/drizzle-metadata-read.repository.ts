/**
 * @module modules/metadata/infrastructure/drizzle-metadata-read.repository
 * Implementação PostgreSQL/Drizzle das consultas de metadados e proveniência oficial.
 * Contém apenas leitura e projeção em Read Models, sem regras de negócio.
 */

import { Inject, Injectable } from '@nestjs/common';
import { desc, sql } from 'drizzle-orm';
import type { AppDatabase } from '../../../db/client';
import { DRIZZLE_DB } from '../../../db/database.module';
import { commitments, expensePayments, sourceFiles, type SourceFileRow } from '../../../db/schema';
import type { MetadataReadRepository } from '../domain/metadata-read.repository';
import type {
  AgencyCatalogReadModel,
  GlobalDateBoundsReadModel,
  SourceFileReadModel,
  YearCommitmentTotalsReadModel,
  YearPaymentTotalsReadModel,
} from '../domain/metadata.read-models';

/**
 * Converte uma linha da tabela `source_files` para o Read Model público com datas ISO.
 */
export function mapSourceRowToReadModel(row: SourceFileRow): SourceFileReadModel {
  return {
    id: row.id,
    fileName: row.fileName,
    sourceUrl: row.sourceUrl,
    releaseUrl: row.releaseUrl,
    sha256: row.sha256,
    sizeBytes: row.sizeBytes,
    rowCount: row.rowCount,
    importedRows: row.importedRows,
    skippedRows: row.skippedRows,
    status: row.status,
    errorMessage: row.errorMessage,
    downloadedAt: row.downloadedAt ? row.downloadedAt.toISOString() : null,
    importedAt: row.importedAt.toISOString(),
  };
}

@Injectable()
export class DrizzleMetadataReadRepository implements MetadataReadRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: AppDatabase) {}

  async findAllSources(): Promise<SourceFileReadModel[]> {
    const rows = await this.db
      .select()
      .from(sourceFiles)
      .orderBy(desc(sourceFiles.importedAt), desc(sourceFiles.id));

    return rows.map(mapSourceRowToReadModel);
  }

  async getYearPaymentTotals(): Promise<YearPaymentTotalsReadModel[]> {
    const rows = await this.db
      .select({
        fiscalYear: expensePayments.fiscalYear,
        paymentCount: sql<number>`count(*)::int`,
        paidTotal: sql<string>`coalesce(sum(${expensePayments.paidAmount}), 0)::numeric(19,4)::text`,
        settledTotal: sql<string>`coalesce(sum(${expensePayments.settledAmount}), 0)::numeric(19,4)::text`,
        settledCancelledTotal: sql<string>`coalesce(sum(${expensePayments.settledCancelledAmount}), 0)::numeric(19,4)::text`,
        committedCancelledTotal: sql<string>`coalesce(sum(${expensePayments.committedCancelledAmount}), 0)::numeric(19,4)::text`,
      })
      .from(expensePayments)
      .groupBy(expensePayments.fiscalYear)
      .orderBy(expensePayments.fiscalYear);

    return rows.map((row) => ({
      fiscalYear: row.fiscalYear,
      paymentCount: row.paymentCount,
      paidTotal: row.paidTotal,
      settledTotal: row.settledTotal,
      settledCancelledTotal: row.settledCancelledTotal,
      committedCancelledTotal: row.committedCancelledTotal,
    }));
  }

  async getYearCommitmentTotals(): Promise<YearCommitmentTotalsReadModel[]> {
    const result = await this.db.execute<{
      fiscal_year: number;
      commitment_count: number;
      committed_total: string;
    }>(sql`
      SELECT
        dedup.fiscal_year::int AS fiscal_year,
        count(*)::int AS commitment_count,
        coalesce(sum(c.committed_amount), 0)::numeric(19,4)::text AS committed_total
      FROM (
        SELECT DISTINCT fiscal_year, commitment_id
        FROM ${expensePayments}
      ) dedup
      INNER JOIN ${commitments} c ON c.id = dedup.commitment_id
      GROUP BY dedup.fiscal_year
      ORDER BY dedup.fiscal_year
    `);

    return result.rows.map((row) => ({
      fiscalYear: row.fiscal_year,
      commitmentCount: row.commitment_count,
      committedTotal: row.committed_total,
    }));
  }

  async getGlobalDateBounds(): Promise<GlobalDateBoundsReadModel> {
    const result = await this.db.execute<{
      min_payment_date: string | null;
      max_payment_date: string | null;
      total_commitments: number;
    }>(sql`
      SELECT
        (SELECT min(${expensePayments.paymentDate})::text FROM ${expensePayments}) AS min_payment_date,
        (SELECT max(${expensePayments.paymentDate})::text FROM ${expensePayments}) AS max_payment_date,
        (SELECT count(*)::int FROM ${commitments}) AS total_commitments
    `);

    const row = result.rows[0];
    return {
      minPaymentDate: row?.min_payment_date ?? null,
      maxPaymentDate: row?.max_payment_date ?? null,
      totalCommitments: row?.total_commitments ?? 0,
    };
  }

  async getAgencyCatalog(): Promise<AgencyCatalogReadModel[]> {
    const rows = await this.db
      .select({
        uoNameNormalized: commitments.uoNameNormalized,
        uoName: sql<string>`max(${commitments.uoName})`,
        uoCodes: sql<
          string[]
        >`array_agg(distinct ${commitments.uoCode} order by ${commitments.uoCode})`,
      })
      .from(commitments)
      .groupBy(commitments.uoNameNormalized)
      .orderBy(sql`max(${commitments.uoName})`);

    return rows.map((row) => ({
      uoName: row.uoName,
      uoNameNormalized: row.uoNameNormalized,
      uoCodes: row.uoCodes,
    }));
  }
}
