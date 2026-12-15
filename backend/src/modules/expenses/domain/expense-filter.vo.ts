/**
 * @module modules/expenses/domain/expense-filter.vo
 * Value Object que encapsula e valida todas as regras de filtragem multi-exercício,
 * consistência de datas/valores e bloqueio de busca por CPF (LGPD - RNF05).
 */

import type {
  AppliedFilters,
  ExpenseFilterQuery,
  ExpenseMetric,
  SupplierType,
} from '@fiscaliza-bh/shared';
import { DomainValidationError } from '../../../common/domain/domain-validation.error';
import { Money } from './money.vo';

export interface ExpenseFilterProps {
  readonly years: number[];
  readonly dateFrom: string | null;
  readonly dateTo: string | null;
  readonly rawAgency: string | null;
  readonly agencyCode: string | null;
  readonly agencyNameTerm: string | null;
  readonly rawSupplier: string | null;
  readonly supplierDocumentDigits: string | null;
  readonly supplierNameTerm: string | null;
  readonly supplierType: SupplierType | null;
  readonly rawDescription: string | null;
  readonly descriptionTerm: string | null;
  readonly fundingSourceTerm: string | null;
  readonly minAmount: string | null;
  readonly maxAmount: string | null;
  readonly metric: ExpenseMetric;
}

function normalizeSearchText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function assertValidCalendarDate(isoDate: string, fieldName: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    throw new DomainValidationError(`Data inválida em "${fieldName}": "${isoDate}".`);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));

  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    throw new DomainValidationError(`Data calendário inexistente em "${fieldName}": "${isoDate}".`);
  }

  return isoDate;
}

function parseFiscalYears(year?: number, yearsCsv?: string): number[] {
  const uniqueYears = new Set<number>();

  if (year !== undefined) {
    if (year < 2022 || year > 2100) {
      throw new DomainValidationError(
        `Exercício fora do intervalo suportado (2022–2100): ${year}.`,
      );
    }
    uniqueYears.add(year);
  }

  if (yearsCsv !== undefined) {
    for (const token of yearsCsv.split(',')) {
      const parsed = Number(token.trim());
      if (!Number.isInteger(parsed) || parsed < 2022 || parsed > 2100) {
        throw new DomainValidationError(
          `Exercício inválido em "years": "${token}". Valores aceitos: 2022 a 2100.`,
        );
      }
      uniqueYears.add(parsed);
    }
  }

  return Array.from(uniqueYears).sort((a, b) => a - b);
}

function resolveAgencyFilter(rawAgency: string | null): {
  agencyCode: string | null;
  agencyNameTerm: string | null;
} {
  if (!rawAgency) {
    return { agencyCode: null, agencyNameTerm: null };
  }
  if (/^\d+$/.test(rawAgency)) {
    return { agencyCode: rawAgency, agencyNameTerm: null };
  }
  return { agencyCode: null, agencyNameTerm: normalizeSearchText(rawAgency) };
}

function resolveSupplierFilter(rawSupplier: string | null): {
  supplierDocumentDigits: string | null;
  supplierNameTerm: string | null;
} {
  if (!rawSupplier) {
    return { supplierDocumentDigits: null, supplierNameTerm: null };
  }

  const looksLikeDocument = /^[\d.\-/\s]+$/.test(rawSupplier);
  const digits = rawSupplier.replace(/\D+/g, '');

  // Proteção LGPD (RNF05): não expor nem permitir consulta direta por CPF individual.
  if (looksLikeDocument && digits.length === 11) {
    throw new DomainValidationError(
      'Busca direta por CPF não é permitida pela política de privacidade (LGPD).',
    );
  }

  if (looksLikeDocument && digits.length === 14) {
    return { supplierDocumentDigits: digits, supplierNameTerm: null };
  }

  return { supplierDocumentDigits: null, supplierNameTerm: normalizeSearchText(rawSupplier) };
}

export class ExpenseFilter {
  private constructor(private readonly props: ExpenseFilterProps) {}

  /**
   * Cria um filtro validado aplicando todas as invariantes de negócio e LGPD.
   */
  static fromQuery(query: ExpenseFilterQuery): ExpenseFilter {
    const years = parseFiscalYears(query.year, query.years);
    const dateFrom = query.dateFrom ? assertValidCalendarDate(query.dateFrom, 'dateFrom') : null;
    const dateTo = query.dateTo ? assertValidCalendarDate(query.dateTo, 'dateTo') : null;

    if (dateFrom !== null && dateTo !== null && dateFrom > dateTo) {
      throw new DomainValidationError('O parâmetro dateFrom não pode ser posterior a dateTo.');
    }

    const minMoney = query.minAmount ? Money.fromString(query.minAmount) : null;
    const maxMoney = query.maxAmount ? Money.fromString(query.maxAmount) : null;

    if (minMoney !== null && maxMoney !== null && minMoney.isGreaterThan(maxMoney)) {
      throw new DomainValidationError('O parâmetro minAmount não pode ser maior que maxAmount.');
    }

    const rawAgency = query.agency?.trim() ?? null;
    const { agencyCode, agencyNameTerm } = resolveAgencyFilter(rawAgency);

    const rawSupplier = query.supplier?.trim() ?? null;
    const { supplierDocumentDigits, supplierNameTerm } = resolveSupplierFilter(rawSupplier);

    const rawDescription = query.q?.trim() ?? null;
    const descriptionTerm = rawDescription ? normalizeSearchText(rawDescription) : null;
    const fundingSourceTerm = query.fundingSource?.trim() ?? null;

    return new ExpenseFilter({
      years,
      dateFrom,
      dateTo,
      rawAgency,
      agencyCode,
      agencyNameTerm,
      rawSupplier,
      supplierDocumentDigits,
      supplierNameTerm,
      supplierType: query.supplierType ?? null,
      rawDescription,
      descriptionTerm,
      fundingSourceTerm,
      minAmount: minMoney ? minMoney.toDbString() : null,
      maxAmount: maxMoney ? maxMoney.toDbString() : null,
      metric: query.metric,
    });
  }

  get years(): readonly number[] {
    return this.props.years;
  }

  get dateFrom(): string | null {
    return this.props.dateFrom;
  }

  get dateTo(): string | null {
    return this.props.dateTo;
  }

  get agencyCode(): string | null {
    return this.props.agencyCode;
  }

  get agencyNameTerm(): string | null {
    return this.props.agencyNameTerm;
  }

  get supplierDocumentDigits(): string | null {
    return this.props.supplierDocumentDigits;
  }

  get supplierNameTerm(): string | null {
    return this.props.supplierNameTerm;
  }

  get supplierType(): SupplierType | null {
    return this.props.supplierType;
  }

  get descriptionTerm(): string | null {
    return this.props.descriptionTerm;
  }

  get fundingSourceTerm(): string | null {
    return this.props.fundingSourceTerm;
  }

  get minAmount(): string | null {
    return this.props.minAmount;
  }

  get maxAmount(): string | null {
    return this.props.maxAmount;
  }

  get metric(): ExpenseMetric {
    return this.props.metric;
  }

  /**
   * Converte os parâmetros validados para o espelho público exibido nas respostas da API.
   */
  toAppliedFilters(): AppliedFilters {
    return {
      years: [...this.props.years],
      dateFrom: this.props.dateFrom,
      dateTo: this.props.dateTo,
      agency: this.props.rawAgency,
      supplier: this.props.rawSupplier,
      supplierType: this.props.supplierType,
      q: this.props.rawDescription,
      fundingSource: this.props.fundingSourceTerm,
      minAmount: this.props.minAmount,
      maxAmount: this.props.maxAmount,
      metric: this.props.metric,
    };
  }
}
