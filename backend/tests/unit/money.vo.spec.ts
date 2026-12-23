/**
 * @module tests/unit/money.vo
 * Valida o Value Object {@link Money} contra perda IEEE 754, escalas de bilhões,
 * divisões por zero, percentuais e rejeição de entradas inválidas.
 */

import { describe, expect, it } from 'vitest';
import { DomainValidationError } from '../../src/common/domain/domain-validation.error';
import { Money } from '../../src/modules/expenses/domain/money.vo';

describe('Money (Value Object)', () => {
  it('mantém precisão exata em subtrações e somas bilionárias sem erro de ponto flutuante', () => {
    const gross = Money.fromString('0.3000');
    const cancelled = Money.fromString('0.1000');
    expect(gross.subtract(cancelled).toDbString()).toBe('0.2000');

    const y2024 = Money.fromString('18055233436.85');
    const y2025 = Money.fromString('19054050308.06');
    expect(y2024.add(y2025).toDbString()).toBe('37109283744.9100');
  });

  it('trata divisão por zero retornando 0.0000 e calcula média com 4 casas decimais', () => {
    const total = Money.fromString('1003.2300');
    expect(total.divideBy(0).toDbString()).toBe('0.0000');
    expect(total.divideBy(4).toDbString()).toBe('250.8075');
  });

  it('calcula participação percentual e compara valores corretamente', () => {
    const part = Money.fromString('123.6000');
    const total = Money.fromString('3126.8300');

    expect(part.percentOf(Money.zero())).toBe('0.00');
    expect(part.percentOf(total)).toBe('3.95');
    expect(total.isGreaterThan(part)).toBe(true);
    expect(part.isGreaterThan(total)).toBe(false);
  });

  it('rejeita strings monetárias inválidas lançando DomainValidationError', () => {
    expect(() => Money.fromString('abc')).toThrow(DomainValidationError);
    expect(() => Money.fromString('')).toThrow(DomainValidationError);
  });
});
