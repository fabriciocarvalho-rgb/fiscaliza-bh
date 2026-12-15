/**
 * @module modules/expenses/application/expense-summary.service
 * Serviço de aplicação responsável pelo resumo financeiro consolidado (`GET /api/expenses/summary`).
 */

import type { ExpenseFilterQuery, ExpenseSummaryResponse } from '@fiscaliza-bh/shared';
import { Inject, Injectable } from '@nestjs/common';
import { buildExpenseSummary } from '../domain/expense-calculations';
import { ExpenseFilter } from '../domain/expense-filter.vo';
import {
  EXPENSE_READ_REPOSITORY,
  type ExpenseReadRepository,
} from '../domain/expense-read.repository';

@Injectable()
export class ExpenseSummaryService {
  constructor(
    @Inject(EXPENSE_READ_REPOSITORY)
    private readonly expenseRepository: ExpenseReadRepository,
  ) {}

  async execute(query: ExpenseFilterQuery): Promise<ExpenseSummaryResponse> {
    const filter = ExpenseFilter.fromQuery(query);
    const readModel = await this.expenseRepository.getSummary(filter);

    return buildExpenseSummary(readModel, filter.toAppliedFilters(), filter.metric);
  }
}
