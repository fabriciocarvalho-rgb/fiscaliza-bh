/**
 * @module modules/expenses/domain/expense-read.repository
 * Porta de leitura (CQRS leve) que define os Read Models devolvidos pelo banco
 * para listagem paginada, resumo financeiro e visões analíticas.
 */

import type { ExpenseOrderBy } from '@fiscaliza-bh/shared';
import type { ExpenseFilter } from './expense-filter.vo';
import type {
  AgencyRankingReadModel,
  ExpenseListPageReadModel,
  ExpenseMonthlySeriesReadModel,
  ExpenseSummaryReadModel,
  SupplierRankingReadModel,
} from './expense.read-models';

export const EXPENSE_READ_REPOSITORY = Symbol('EXPENSE_READ_REPOSITORY');

export interface PaginatedExpensesInput {
  readonly filter: ExpenseFilter;
  readonly orderBy: ExpenseOrderBy;
  readonly page: number;
  readonly limit: number;
}

export interface ExpenseReadRepository {
  findPaginated(input: PaginatedExpensesInput): Promise<ExpenseListPageReadModel>;
  getSummary(filter: ExpenseFilter): Promise<ExpenseSummaryReadModel>;
  getMonthlyTotals(filter: ExpenseFilter): Promise<ExpenseMonthlySeriesReadModel>;
  getAgencyTotals(filter: ExpenseFilter, limit: number): Promise<AgencyRankingReadModel>;
  getSupplierTotals(filter: ExpenseFilter, limit: number): Promise<SupplierRankingReadModel>;
}
