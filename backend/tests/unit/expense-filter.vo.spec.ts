/**
 * @module tests/unit/expense-filter.vo
 * Valida as regras de negócio de {@link ExpenseFilter}: consolidação multi-exercício,
 * datas calendário reais, intervalos consistentes, normalização e bloqueio LGPD de CPF.
 */

import { describe, expect, it } from 'vitest';
import { DomainValidationError } from '../../src/common/domain/domain-validation.error';
import { ExpenseFilter } from '../../src/modules/expenses/domain/expense-filter.vo';

describe('ExpenseFilter (Value Object)', () => {
  it('consolida year + years em ordem crescente sem duplicidade e gera espelho de filtros', () => {
    const filter = ExpenseFilter.fromQuery({
      year: 2025,
      years: '2026,2022,2025',
      metric: 'paid_amount',
    });

    expect(filter.years).toEqual([2022, 2025, 2026]);
    expect(filter.toAppliedFilters()).toEqual({
      years: [2022, 2025, 2026],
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
    });
  });

  it('normaliza órgão/descrição sem acentos e extrai dígitos de CNPJ válido', () => {
    const filter = ExpenseFilter.fromQuery({
      agency: 'Superintendência de Mobilidade',
      supplier: '07.266.248/0001-48',
      q: 'Aquisição   Escolar',
      fundingSource: '500',
      minAmount: '100.5',
      maxAmount: '2000',
      metric: 'committed_amount',
    });

    expect(filter.agencyCode).toBeNull();
    expect(filter.agencyNameTerm).toBe('superintendencia de mobilidade');
    expect(filter.supplierDocumentDigits).toBe('07266248000148');
    expect(filter.supplierNameTerm).toBeNull();
    expect(filter.descriptionTerm).toBe('aquisicao escolar');
    expect(filter.minAmount).toBe('100.5000');
    expect(filter.maxAmount).toBe('2000.0000');
  });

  it('reconhece código numérico de UO em agency sem normalizar como texto', () => {
    const filter = ExpenseFilter.fromQuery({
      agency: '2302',
      metric: 'paid_amount',
    });

    expect(filter.agencyCode).toBe('2302');
    expect(filter.agencyNameTerm).toBeNull();
  });

  it('bloqueia busca direta por CPF (cru ou formatado) em cumprimento à LGPD (RNF05)', () => {
    expect(() =>
      ExpenseFilter.fromQuery({ supplier: '26945398668', metric: 'paid_amount' }),
    ).toThrow(DomainValidationError);

    expect(() =>
      ExpenseFilter.fromQuery({ supplier: '269.453.986-68', metric: 'paid_amount' }),
    ).toThrow(DomainValidationError);
  });

  it('rejeita anos fora do intervalo, datas inexistentes e intervalos invertidos', () => {
    expect(() => ExpenseFilter.fromQuery({ year: 2021, metric: 'paid_amount' })).toThrow(
      DomainValidationError,
    );
    expect(() => ExpenseFilter.fromQuery({ years: '2025,1999', metric: 'paid_amount' })).toThrow(
      DomainValidationError,
    );
    expect(() =>
      ExpenseFilter.fromQuery({ dateFrom: '2025-02-30', metric: 'paid_amount' }),
    ).toThrow(DomainValidationError);
    expect(() =>
      ExpenseFilter.fromQuery({
        dateFrom: '2025-12-31',
        dateTo: '2025-01-01',
        metric: 'paid_amount',
      }),
    ).toThrow(DomainValidationError);
    expect(() =>
      ExpenseFilter.fromQuery({
        minAmount: '500.00',
        maxAmount: '100.00',
        metric: 'paid_amount',
      }),
    ).toThrow(DomainValidationError);
  });
});
