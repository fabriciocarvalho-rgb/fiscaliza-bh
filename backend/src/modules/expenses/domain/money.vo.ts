/**
 * @module modules/expenses/domain/money.vo
 * Value Object imutável para aritmética monetária exata via `decimal.js`,
 * garantindo aderência ao requisito RNF01 (tolerância zero de centavos).
 */

import Decimal from 'decimal.js';
import { DomainValidationError } from '../../../common/domain/domain-validation.error';

export class Money {
  private constructor(private readonly value: Decimal) {}

  /**
   * Constrói um valor monetário a partir de representação textual decimal validada.
   */
  static fromString(raw: string): Money {
    try {
      return new Money(new Decimal(raw.trim()));
    } catch {
      throw new DomainValidationError(`Valor monetário inválido: "${raw}".`);
    }
  }

  /**
   * Retorna instância representando zero (`0.0000`).
   */
  static zero(): Money {
    return new Money(new Decimal(0));
  }

  add(other: Money): Money {
    return new Money(this.value.plus(other.value));
  }

  subtract(other: Money): Money {
    return new Money(this.value.minus(other.value));
  }

  /**
   * Divide pelo divisor inteiro informado; retorna zero quando o divisor não é positivo.
   */
  divideBy(divisor: number): Money {
    if (divisor <= 0) {
      return Money.zero();
    }
    return new Money(this.value.div(divisor));
  }

  /**
   * Calcula a participação percentual (`0.00` a `100.00`) deste valor sobre um total.
   */
  percentOf(total: Money): string {
    if (total.value.lte(0)) {
      return '0.00';
    }
    return this.value.div(total.value).times(100).toFixed(2);
  }

  isGreaterThan(other: Money): boolean {
    return this.value.gt(other.value);
  }

  /**
   * Serializa no padrão `NUMERIC(19, 4)` usado pelo PostgreSQL e pelos contratos JSON da API.
   */
  toDbString(): string {
    return this.value.toFixed(4);
  }
}
