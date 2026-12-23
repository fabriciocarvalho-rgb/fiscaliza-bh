/**
 * @module tests/unit/expenses-application
 * Valida os serviços de aplicação do módulo `expenses` isolados do PostgreSQL
 * usando um repositório fake em memória que implementa {@link ExpenseReadRepository}.
 */

import { describe, expect, it, vi } from 'vitest';
import { DomainValidationError } from '../../src/common/domain/domain-validation.error';
import { ExpenseAnalyticsService } from '../../src/modules/expenses/application/expense-analytics.service';
import { ExpenseSummaryService } from '../../src/modules/expenses/application/expense-summary.service';
import { ListExpensesService } from '../../src/modules/expenses/application/list-expenses.service';
import type { ExpenseReadRepository } from '../../src/modules/expenses/domain/expense-read.repository';

function createInMemoryRepository() {
  const findPaginated = vi.fn().mockResolvedValue({
    items: [],
    summary: {
      totalRecords: 8,
      uniqueCommitments: 5,
      paidTotal: '3126.8300',
      settledTotal: '3126.8300',
      settledCancelledTotal: '0.0000',
      committedTotal: '5938.4300',
      committedCancelledTotal: '1553.8200',
    },
  });
  const getSummary = vi.fn().mockResolvedValue({
    totalRecords: 8,
    paidRecordsCount: 7,
    uniqueCommitments: 5,
    grossPaidTotal: '3126.8300',
    grossSettledTotal: '3126.8300',
    settledCancelledTotal: '0.0000',
    grossCommittedTotal: '5938.4300',
    committedCancelledTotal: '1553.8200',
    minPaidAmount: '3.2300',
    maxPaidAmount: '1500.0000',
    sources: [],
  });
  const getMonthlyTotals = vi.fn().mockResolvedValue({
    months: [
      {
        year: 2025,
        month: 12,
        recordCount: 1,
        paidTotal: '3.2300',
        settledTotal: '3.2300',
        committedTotal: '2138.4300',
      },
    ],
    withoutDate: { count: 1, amount: '0.0000' },
  });
  const getAgencyTotals = vi.fn().mockResolvedValue({
    totalAmount: '1000.0000',
    items: [],
  });
  const getSupplierTotals = vi.fn().mockResolvedValue({
    totalAmount: '1000.0000',
    items: [],
  });

  const repository: ExpenseReadRepository = {
    findPaginated,
    getSummary,
    getMonthlyTotals,
    getAgencyTotals,
    getSupplierTotals,
  };

  return {
    repository,
    spies: {
      findPaginated,
      getSummary,
      getMonthlyTotals,
      getAgencyTotals,
      getSupplierTotals,
    },
  };
}

describe('Serviços de aplicação de expenses (CQRS leve sem banco)', () => {
  it('bloqueia busca por CPF no domínio antes mesmo de consultar o repositório', async () => {
    const { repository, spies } = createInMemoryRepository();
    const listService = new ListExpensesService(repository);
    const summaryService = new ExpenseSummaryService(repository);
    const analyticsService = new ExpenseAnalyticsService(repository);

    await expect(
      listService.execute({
        supplier: '269.453.986-68',
        metric: 'paid_amount',
        orderBy: 'date_desc',
        page: 1,
        limit: 25,
      }),
    ).rejects.toThrow(DomainValidationError);

    await expect(
      summaryService.execute({ supplier: '26945398668', metric: 'paid_amount' }),
    ).rejects.toThrow(DomainValidationError);

    await expect(
      analyticsService.getBySupplier({ supplier: '26945398668', limit: 10, metric: 'paid_amount' }),
    ).rejects.toThrow(DomainValidationError);

    expect(spies.findPaginated).not.toHaveBeenCalled();
    expect(spies.getSummary).not.toHaveBeenCalled();
    expect(spies.getSupplierTotals).not.toHaveBeenCalled();
  });

  it('calcula pageInfo, líquidos contábeis e série mensal a partir dos Read Models', async () => {
    const { repository } = createInMemoryRepository();
    const listService = new ListExpensesService(repository);
    const summaryService = new ExpenseSummaryService(repository);
    const analyticsService = new ExpenseAnalyticsService(repository);

    const listResult = await listService.execute({
      year: 2025,
      metric: 'paid_amount',
      orderBy: 'date_desc',
      page: 2,
      limit: 3,
    });
    expect(listResult.pageInfo).toEqual({
      page: 2,
      limit: 3,
      totalRecords: 8,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: true,
    });
    expect(listResult.appliedFilters.years).toEqual([2025]);

    const summaryResult = await summaryService.execute({ metric: 'paid_amount' });
    expect(summaryResult.netCommittedTotal).toBe('4384.6100');
    expect(summaryResult.averagePaidAmount).toBe('446.6900');

    const monthlyResult = await analyticsService.getByMonth({ year: 2025, metric: 'paid_amount' });
    expect(monthlyResult.totalAmount).toBe('3.2300');
    expect(monthlyResult.withoutDateCount).toBe(1);
    expect(monthlyResult.items[0]?.label).toBe('2025-12');
    expect(monthlyResult.items[0]?.sharePercent).toBe('100.00');
  });
});
