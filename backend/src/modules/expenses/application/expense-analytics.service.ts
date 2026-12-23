/**
 * @module modules/expenses/application/expense-analytics.service
 * Serviço de aplicação que orquestra visões analíticas (série mensal, órgãos e credores).
 */

import type {
  ExpenseByAgencyResponse,
  ExpenseByMonthResponse,
  ExpenseBySupplierResponse,
  ExpenseFilterQuery,
  ExpenseRankingQuery,
} from '@fiscaliza-bh/shared';
import { Inject, Injectable } from '@nestjs/common';
import {
  buildAgencyRanking,
  buildMonthlySeries,
  buildSupplierRanking,
} from '../domain/expense-calculations';
import { ExpenseFilter } from '../domain/expense-filter.vo';
import {
  EXPENSE_READ_REPOSITORY,
  type ExpenseReadRepository,
} from '../domain/expense-read.repository';

@Injectable()
export class ExpenseAnalyticsService {
  constructor(
    @Inject(EXPENSE_READ_REPOSITORY)
    private readonly expenseRepository: ExpenseReadRepository,
  ) {}

  async getByMonth(query: ExpenseFilterQuery): Promise<ExpenseByMonthResponse> {
    const filter = ExpenseFilter.fromQuery(query);
    const readModel = await this.expenseRepository.getMonthlyTotals(filter);

    return buildMonthlySeries(readModel, filter.toAppliedFilters(), filter.metric);
  }

  async getByAgency(query: ExpenseRankingQuery): Promise<ExpenseByAgencyResponse> {
    const filter = ExpenseFilter.fromQuery(query);
    const readModel = await this.expenseRepository.getAgencyTotals(filter, query.limit);

    return buildAgencyRanking(readModel, filter.toAppliedFilters(), filter.metric);
  }

  async getBySupplier(query: ExpenseRankingQuery): Promise<ExpenseBySupplierResponse> {
    const filter = ExpenseFilter.fromQuery(query);
    const readModel = await this.expenseRepository.getSupplierTotals(filter, query.limit);

    return buildSupplierRanking(readModel, filter.toAppliedFilters(), filter.metric);
  }
}
