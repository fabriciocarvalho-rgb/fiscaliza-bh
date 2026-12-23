/**
 * @module tests/unit/expense-calculations
 * Valida regras puras de cálculo sobre Read Models: paginação clássica, líquidos,
 * médias, acumulado mensal e percentuais por órgão/credor.
 */

import type { AppliedFilters } from '@fiscaliza-bh/shared';
import { describe, expect, it } from 'vitest';
import {
  buildAgencyRanking,
  buildExpenseSummary,
  buildMonthlySeries,
  buildPageInfo,
  buildSupplierRanking,
} from '../../src/modules/expenses/domain/expense-calculations';

const BASE_APPLIED_FILTERS: AppliedFilters = {
  years: [2025],
  dateFrom: null,
  dateTo: null,
  agency: null,
  supplier: null,
  supplierType: null,
  q: null,
  fundingSource: null,
  minAmount: null,
  maxAmount: null,
  metric: 'paid_amount',
};

describe('expense-calculations (regras de domínio sobre Read Models)', () => {
  it('calcula PageInfo corretamente para base vazia, primeira página, intermediária e última', () => {
    expect(buildPageInfo(1, 25, 0)).toEqual({
      page: 1,
      limit: 25,
      totalRecords: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPreviousPage: false,
    });

    expect(buildPageInfo(1, 3, 8)).toEqual({
      page: 1,
      limit: 3,
      totalRecords: 8,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: false,
    });

    expect(buildPageInfo(2, 3, 8)).toEqual({
      page: 2,
      limit: 3,
      totalRecords: 8,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: true,
    });

    expect(buildPageInfo(3, 3, 8)).toEqual({
      page: 3,
      limit: 3,
      totalRecords: 8,
      totalPages: 3,
      hasNextPage: false,
      hasPreviousPage: true,
    });
  });

  it('deriva valores líquidos (bruto - anulado) e média sem erros decimais em buildExpenseSummary', () => {
    const summary = buildExpenseSummary(
      {
        totalRecords: 6,
        paidRecordsCount: 4,
        uniqueCommitments: 3,
        grossPaidTotal: '1003.2300',
        grossSettledTotal: '1126.8300',
        settledCancelledTotal: '123.6000',
        grossCommittedTotal: '5938.4300',
        committedCancelledTotal: '1553.8200',
        minPaidAmount: '3.2300',
        maxPaidAmount: '400.0000',
        sources: [],
      },
      BASE_APPLIED_FILTERS,
      'paid_amount',
    );

    expect(summary.netSettledTotal).toBe('1003.2300');
    expect(summary.netCommittedTotal).toBe('4384.6100');
    expect(summary.averagePaidAmount).toBe('250.8075');
  });

  it('constrói série mensal com acumulado pago e sharePercent alinhado à métrica escolhida', () => {
    const series = buildMonthlySeries(
      {
        months: [
          {
            year: 2025,
            month: 2,
            recordCount: 1,
            paidTotal: '300.0000',
            settledTotal: '300.0000',
            committedTotal: '1000.0000',
          },
          {
            year: 2025,
            month: 12,
            recordCount: 2,
            paidTotal: '703.2300',
            settledTotal: '900.0000',
            committedTotal: '3000.0000',
          },
        ],
        withoutDate: { count: 1, amount: '0.0000' },
      },
      { ...BASE_APPLIED_FILTERS, metric: 'committed_amount' },
      'committed_amount',
    );

    expect(series.totalAmount).toBe('4000.0000');
    expect(series.withoutDateCount).toBe(1);
    expect(series.items).toEqual([
      {
        year: 2025,
        month: 2,
        label: '2025-02',
        recordCount: 1,
        paidTotal: '300.0000',
        settledTotal: '300.0000',
        cumulativePaidTotal: '300.0000',
        sharePercent: '25.00',
      },
      {
        year: 2025,
        month: 12,
        label: '2025-12',
        recordCount: 2,
        paidTotal: '703.2300',
        settledTotal: '900.0000',
        cumulativePaidTotal: '1003.2300',
        sharePercent: '75.00',
      },
    ]);
  });

  it('calcula participação percentual nos rankings por órgão e por credor', () => {
    const agencyRanking = buildAgencyRanking(
      {
        totalAmount: '1000.0000',
        items: [
          {
            uoName: 'FUNDO MUNICIPAL DE SAÚDE',
            uoNameNormalized: 'fundo municipal de saude',
            uoCodes: ['2302'],
            recordCount: 3,
            uniqueCommitments: 2,
            paidTotal: '750.0000',
            settledTotal: '800.0000',
            committedTotal: '1000.0000',
          },
        ],
      },
      BASE_APPLIED_FILTERS,
      'paid_amount',
    );
    expect(agencyRanking.items[0]?.sharePercent).toBe('75.00');

    const supplierRanking = buildSupplierRanking(
      {
        totalAmount: '500.0000',
        items: [
          {
            supplierName: 'JOAO NATALINO DA SILVA',
            supplierDocumentMasked: '***.453.986-**',
            supplierType: 'PF',
            recordCount: 2,
            uniqueCommitments: 1,
            paidTotal: '125.0000',
            settledTotal: '125.0000',
            committedTotal: '2138.4300',
          },
        ],
      },
      BASE_APPLIED_FILTERS,
      'paid_amount',
    );
    expect(supplierRanking.items[0]?.sharePercent).toBe('25.00');
  });
});
