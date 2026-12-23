/**
 * @module modules/expenses/domain/expense-calculations
 * Regras puras de cálculo financeiro e montagem de respostas determinísticas
 * sobre os Read Models devolvidos pelo repositório.
 */

import type {
  AppliedFilters,
  ExpenseByAgencyResponse,
  ExpenseByMonthItem,
  ExpenseByMonthResponse,
  ExpenseBySupplierResponse,
  ExpenseMetric,
  ExpenseSummaryResponse,
  PageInfo,
} from '@fiscaliza-bh/shared';
import type {
  AgencyRankingReadModel,
  ExpenseMonthlySeriesReadModel,
  ExpenseSummaryReadModel,
  SupplierRankingReadModel,
} from './expense.read-models';
import { Money } from './money.vo';

function pickMetricValue(
  values: { paidTotal: string; settledTotal: string; committedTotal: string },
  metric: ExpenseMetric,
): string {
  if (metric === 'settled_amount') {
    return values.settledTotal;
  }
  if (metric === 'committed_amount') {
    return values.committedTotal;
  }
  return values.paidTotal;
}

/**
 * Calcula metadados determinísticos de paginação clássica (`page`/`limit`).
 */
export function buildPageInfo(page: number, limit: number, totalRecords: number): PageInfo {
  const totalPages = totalRecords === 0 ? 0 : Math.ceil(totalRecords / limit);
  return {
    page,
    limit,
    totalRecords,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1 && totalRecords > 0,
  };
}

/**
 * Deriva valores líquidos, média e resposta final do resumo financeiro.
 */
export function buildExpenseSummary(
  readModel: ExpenseSummaryReadModel,
  appliedFilters: AppliedFilters,
  metric: ExpenseMetric,
): ExpenseSummaryResponse {
  const grossPaid = Money.fromString(readModel.grossPaidTotal);
  const grossSettled = Money.fromString(readModel.grossSettledTotal);
  const settledCancelled = Money.fromString(readModel.settledCancelledTotal);
  const grossCommitted = Money.fromString(readModel.grossCommittedTotal);
  const committedCancelled = Money.fromString(readModel.committedCancelledTotal);

  return {
    metric,
    totalRecords: readModel.totalRecords,
    paidRecordsCount: readModel.paidRecordsCount,
    uniqueCommitments: readModel.uniqueCommitments,
    grossPaidTotal: grossPaid.toDbString(),
    grossSettledTotal: grossSettled.toDbString(),
    settledCancelledTotal: settledCancelled.toDbString(),
    netSettledTotal: grossSettled.subtract(settledCancelled).toDbString(),
    grossCommittedTotal: grossCommitted.toDbString(),
    committedCancelledTotal: committedCancelled.toDbString(),
    netCommittedTotal: grossCommitted.subtract(committedCancelled).toDbString(),
    averagePaidAmount: grossPaid.divideBy(readModel.paidRecordsCount).toDbString(),
    minPaidAmount: Money.fromString(readModel.minPaidAmount).toDbString(),
    maxPaidAmount: Money.fromString(readModel.maxPaidAmount).toDbString(),
    appliedFilters,
    sources: [...readModel.sources],
  };
}

/**
 * Constrói a série mensal cronológica calculando valor acumulado pago e participação percentual.
 */
export function buildMonthlySeries(
  readModel: ExpenseMonthlySeriesReadModel,
  appliedFilters: AppliedFilters,
  metric: ExpenseMetric,
): ExpenseByMonthResponse {
  const withoutDateMoney = Money.fromString(readModel.withoutDate.amount);
  let totalMoney = withoutDateMoney;

  for (const monthRow of readModel.months) {
    totalMoney = totalMoney.add(Money.fromString(pickMetricValue(monthRow, metric)));
  }

  let cumulativePaid = Money.zero();
  const items: ExpenseByMonthItem[] = readModel.months.map((monthRow) => {
    const paid = Money.fromString(monthRow.paidTotal);
    const settled = Money.fromString(monthRow.settledTotal);
    const metricValue = Money.fromString(pickMetricValue(monthRow, metric));

    cumulativePaid = cumulativePaid.add(paid);

    return {
      year: monthRow.year,
      month: monthRow.month,
      label: `${String(monthRow.year)}-${String(monthRow.month).padStart(2, '0')}`,
      recordCount: monthRow.recordCount,
      paidTotal: paid.toDbString(),
      settledTotal: settled.toDbString(),
      cumulativePaidTotal: cumulativePaid.toDbString(),
      sharePercent: metricValue.percentOf(totalMoney),
    };
  });

  return {
    metric,
    totalAmount: totalMoney.toDbString(),
    withoutDateCount: readModel.withoutDate.count,
    withoutDateAmount: withoutDateMoney.toDbString(),
    items,
    appliedFilters,
  };
}

/**
 * Calcula participação percentual de cada órgão sobre o total global do recorte filtrado.
 */
export function buildAgencyRanking(
  readModel: AgencyRankingReadModel,
  appliedFilters: AppliedFilters,
  metric: ExpenseMetric,
): ExpenseByAgencyResponse {
  const totalMoney = Money.fromString(readModel.totalAmount);

  return {
    metric,
    totalAmount: totalMoney.toDbString(),
    items: readModel.items.map((agency) => {
      const metricValue = Money.fromString(pickMetricValue(agency, metric));
      return {
        uoName: agency.uoName,
        uoNameNormalized: agency.uoNameNormalized,
        uoCodes: [...agency.uoCodes],
        recordCount: agency.recordCount,
        uniqueCommitments: agency.uniqueCommitments,
        paidTotal: agency.paidTotal,
        settledTotal: agency.settledTotal,
        committedTotal: agency.committedTotal,
        sharePercent: metricValue.percentOf(totalMoney),
      };
    }),
    appliedFilters,
  };
}

/**
 * Calcula participação percentual de cada credor mantendo o documento mascarado (LGPD).
 */
export function buildSupplierRanking(
  readModel: SupplierRankingReadModel,
  appliedFilters: AppliedFilters,
  metric: ExpenseMetric,
): ExpenseBySupplierResponse {
  const totalMoney = Money.fromString(readModel.totalAmount);

  return {
    metric,
    totalAmount: totalMoney.toDbString(),
    items: readModel.items.map((supplier) => {
      const metricValue = Money.fromString(pickMetricValue(supplier, metric));
      return {
        supplierName: supplier.supplierName,
        supplierDocumentMasked: supplier.supplierDocumentMasked,
        supplierType: supplier.supplierType,
        recordCount: supplier.recordCount,
        uniqueCommitments: supplier.uniqueCommitments,
        paidTotal: supplier.paidTotal,
        settledTotal: supplier.settledTotal,
        sharePercent: metricValue.percentOf(totalMoney),
      };
    }),
    appliedFilters,
  };
}
