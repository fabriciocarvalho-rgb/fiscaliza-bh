/**
 * @module modules/expenses/controllers/expenses.swagger
 * Decorators OpenAPI agrupados para manter os controllers legíveis sem repetir
 * anotações de parâmetros de consulta entre os cinco endpoints de despesas.
 */

import { applyDecorators } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';

/**
 * Documenta os filtros multi-exercício comuns aceitos pelos endpoints de `/api/expenses`.
 */
export function ApiExpenseFilterQueries(): MethodDecorator {
  return applyDecorators(
    ApiQuery({ name: 'year', required: false, type: Number, example: 2025 }),
    ApiQuery({ name: 'years', required: false, type: String, example: '2024,2025' }),
    ApiQuery({ name: 'dateFrom', required: false, type: String, example: '2025-01-01' }),
    ApiQuery({ name: 'dateTo', required: false, type: String, example: '2025-12-31' }),
    ApiQuery({ name: 'agency', required: false, type: String, example: 'Saúde' }),
    ApiQuery({ name: 'supplier', required: false, type: String, example: 'Papelaria' }),
    ApiQuery({ name: 'supplierType', required: false, enum: ['PJ', 'PF', 'UNKNOWN'] }),
    ApiQuery({ name: 'q', required: false, type: String, example: 'medicamentos' }),
    ApiQuery({ name: 'fundingSource', required: false, type: String, example: '500' }),
    ApiQuery({ name: 'minAmount', required: false, type: String, example: '100.00' }),
    ApiQuery({ name: 'maxAmount', required: false, type: String, example: '50000.00' }),
    ApiQuery({
      name: 'metric',
      required: false,
      enum: ['paid_amount', 'settled_amount', 'committed_amount'],
    }),
  );
}

/**
 * Documenta ordenação e paginação clássica (`page`/`limit`) para `GET /api/expenses`.
 */
export function ApiExpensePaginationQueries(): MethodDecorator {
  return applyDecorators(
    ApiQuery({
      name: 'orderBy',
      required: false,
      enum: ['date_desc', 'date_asc', 'amount_desc', 'amount_asc', 'id_desc'],
    }),
    ApiQuery({ name: 'page', required: false, type: Number, example: 1 }),
    ApiQuery({ name: 'limit', required: false, type: Number, example: 25 }),
  );
}

/**
 * Documenta limite de itens retornados em rankings (`by-agency` e `by-supplier`).
 */
export function ApiExpenseRankingQueries(): MethodDecorator {
  return applyDecorators(ApiQuery({ name: 'limit', required: false, type: Number, example: 20 }));
}
