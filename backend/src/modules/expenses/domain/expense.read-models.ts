/**
 * @module modules/expenses/domain/expense.read-models
 * Projeções (Read Models) imutáveis produzidas pelas queries PostgreSQL/Drizzle
 * e consumidas pelos serviços de aplicação e funções de cálculo de domínio (CQRS leve).
 */

import type { ExpenseAggregateSummary, ExpenseListItem, SupplierType } from '@fiscaliza-bh/shared';
import type { SourceFileReadModel } from '../../metadata/domain/metadata.read-models';

export interface ExpenseListPageReadModel {
  readonly items: ExpenseListItem[];
  readonly summary: ExpenseAggregateSummary;
}

export interface ExpenseSummaryReadModel {
  readonly totalRecords: number;
  readonly paidRecordsCount: number;
  readonly uniqueCommitments: number;
  readonly grossPaidTotal: string;
  readonly grossSettledTotal: string;
  readonly settledCancelledTotal: string;
  readonly grossCommittedTotal: string;
  readonly committedCancelledTotal: string;
  readonly minPaidAmount: string;
  readonly maxPaidAmount: string;
  readonly sources: SourceFileReadModel[];
}

export interface MonthlyTotalsReadModel {
  readonly year: number;
  readonly month: number;
  readonly recordCount: number;
  readonly paidTotal: string;
  readonly settledTotal: string;
  readonly committedTotal: string;
}

export interface WithoutDateReadModel {
  readonly count: number;
  readonly amount: string;
}

export interface ExpenseMonthlySeriesReadModel {
  readonly months: MonthlyTotalsReadModel[];
  readonly withoutDate: WithoutDateReadModel;
}

export interface AgencyTotalsReadModel {
  readonly uoName: string;
  readonly uoNameNormalized: string;
  readonly uoCodes: string[];
  readonly recordCount: number;
  readonly uniqueCommitments: number;
  readonly paidTotal: string;
  readonly settledTotal: string;
  readonly committedTotal: string;
}

export interface AgencyRankingReadModel {
  readonly totalAmount: string;
  readonly items: AgencyTotalsReadModel[];
}

export interface SupplierTotalsReadModel {
  readonly supplierName: string | null;
  readonly supplierDocumentMasked: string | null;
  readonly supplierType: SupplierType;
  readonly recordCount: number;
  readonly uniqueCommitments: number;
  readonly paidTotal: string;
  readonly settledTotal: string;
  readonly committedTotal: string;
}

export interface SupplierRankingReadModel {
  readonly totalAmount: string;
  readonly items: SupplierTotalsReadModel[];
}
