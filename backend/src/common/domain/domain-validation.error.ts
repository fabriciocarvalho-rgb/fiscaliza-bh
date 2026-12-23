/**
 * @module common/domain/domain-validation.error
 * Erro de domínio puro (sem acoplamento ao framework HTTP) lançado quando uma regra
 * de negócio ou invariante de consulta é violada (ex.: intervalo invertido ou busca por CPF).
 */

export class DomainValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DomainValidationError';
  }
}
