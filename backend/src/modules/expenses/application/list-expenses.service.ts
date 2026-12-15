/**
 * @module modules/expenses/application/list-expenses.service
 * Serviço de aplicação responsável pela consulta paginada de despesas individuais (`GET /api/expenses`).
 */

import type { ExpenseListQuery, ExpenseListResponse } from '@fiscaliza-bh/shared';
import { Inject, Injectable } from '@nestjs/common';
import { buildPageInfo } from '../domain/expense-calculations';
import { ExpenseFilter } from '../domain/expense-filter.vo';
import {
  EXPENSE_READ_REPOSITORY,
  type ExpenseReadRepository,
} from '../domain/expense-read.repository';

@Injectable()
export class ListExpensesService {
  constructor(
    @Inject(EXPENSE_READ_REPOSITORY)
    private readonly expenseRepository: ExpenseReadRepository,
  ) {}

  async execute(query: ExpenseListQuery): Promise<ExpenseListResponse> {
    const filter = ExpenseFilter.fromQuery(query);
    const readModel = await this.expenseRepository.findPaginated({
      filter,
      orderBy: query.orderBy,
      page: query.page,
      limit: query.limit,
    });

    return {
      items: readModel.items,
      pageInfo: buildPageInfo(query.page, query.limit, readModel.summary.totalRecords),
      summary: readModel.summary,
      appliedFilters: filter.toAppliedFilters(),
    };
  }
}
