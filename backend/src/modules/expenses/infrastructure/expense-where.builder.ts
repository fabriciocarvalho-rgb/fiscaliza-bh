/**
 * @module modules/expenses/infrastructure/expense-where.builder
 * Constrói cláusulas SQL parametrizadas do Drizzle ORM a partir do Value Object {@link ExpenseFilter}.
 */

import type { ExpenseMetric } from '@fiscaliza-bh/shared';
import { and, eq, gte, ilike, inArray, like, lte, or, sql, type SQL } from 'drizzle-orm';
import { commitments, expensePayments } from '../../../db/schema';
import type { ExpenseFilter } from '../domain/expense-filter.vo';

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

/**
 * Seleciona a coluna de data correspondente à métrica contábil solicitada.
 */
export function getMetricDateSql(metric: ExpenseMetric): SQL {
  if (metric === 'settled_amount') {
    return sql`${expensePayments.settlementDate}`;
  }
  if (metric === 'committed_amount') {
    return sql`${commitments.commitmentDate}`;
  }
  return sql`${expensePayments.paymentDate}`;
}

/**
 * Seleciona a coluna monetária correspondente à métrica contábil solicitada.
 */
export function getMetricAmountSql(metric: ExpenseMetric): SQL {
  if (metric === 'settled_amount') {
    return sql`${expensePayments.settledAmount}`;
  }
  if (metric === 'committed_amount') {
    return sql`${commitments.committedAmount}`;
  }
  return sql`${expensePayments.paidAmount}`;
}

function getDateColumn(metric: ExpenseMetric) {
  if (metric === 'settled_amount') {
    return expensePayments.settlementDate;
  }
  if (metric === 'committed_amount') {
    return commitments.commitmentDate;
  }
  return expensePayments.paymentDate;
}

function getAmountColumn(metric: ExpenseMetric) {
  if (metric === 'settled_amount') {
    return expensePayments.settledAmount;
  }
  if (metric === 'committed_amount') {
    return commitments.committedAmount;
  }
  return expensePayments.paidAmount;
}

/**
 * Gera a expressão `WHERE` parametrizada equivalente ao filtro de domínio validado.
 */
export function buildExpenseWhere(filter: ExpenseFilter): SQL {
  const conditions: SQL[] = [];

  if (filter.years.length === 1 && filter.years[0] !== undefined) {
    conditions.push(eq(expensePayments.fiscalYear, filter.years[0]));
  } else if (filter.years.length > 1) {
    conditions.push(inArray(expensePayments.fiscalYear, [...filter.years]));
  }

  const dateCol = getDateColumn(filter.metric);
  if (filter.dateFrom !== null) {
    conditions.push(gte(dateCol, filter.dateFrom));
  }
  if (filter.dateTo !== null) {
    conditions.push(lte(dateCol, filter.dateTo));
  }

  const amountCol = getAmountColumn(filter.metric);
  if (filter.minAmount !== null) {
    conditions.push(gte(amountCol, filter.minAmount));
  }
  if (filter.maxAmount !== null) {
    conditions.push(lte(amountCol, filter.maxAmount));
  }

  if (filter.agencyCode !== null) {
    conditions.push(eq(commitments.uoCode, filter.agencyCode));
  } else if (filter.agencyNameTerm !== null) {
    conditions.push(
      like(commitments.uoNameNormalized, `%${escapeLikePattern(filter.agencyNameTerm)}%`),
    );
  }

  if (filter.supplierDocumentDigits !== null) {
    conditions.push(eq(expensePayments.supplierDocument, filter.supplierDocumentDigits));
  } else if (filter.supplierNameTerm !== null) {
    conditions.push(
      like(
        expensePayments.supplierNameNormalized,
        `%${escapeLikePattern(filter.supplierNameTerm)}%`,
      ),
    );
  }

  if (filter.supplierType !== null) {
    conditions.push(eq(expensePayments.supplierType, filter.supplierType));
  }

  if (filter.descriptionTerm !== null) {
    conditions.push(
      like(commitments.descriptionNormalized, `%${escapeLikePattern(filter.descriptionTerm)}%`),
    );
  }

  if (filter.fundingSourceTerm !== null) {
    const pattern = `%${escapeLikePattern(filter.fundingSourceTerm)}%`;
    const fundingCondition = or(
      eq(commitments.fundingSourceCode, filter.fundingSourceTerm),
      ilike(commitments.fundingSourceName, pattern),
    );
    if (fundingCondition) {
      conditions.push(fundingCondition);
    }
  }

  return and(...conditions) ?? sql`TRUE`;
}
