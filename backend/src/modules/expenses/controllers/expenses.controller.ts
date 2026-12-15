/**
 * @module modules/expenses/controllers/expenses.controller
 * Controlador REST fino para consultas determinísticas multi-exercício sob `/api/expenses`.
 * Valida parâmetros via {@link ZodValidationPipe} e delega aos serviços de aplicação.
 */

import {
  type ExpenseByAgencyResponse,
  type ExpenseByMonthResponse,
  type ExpenseBySupplierResponse,
  type ExpenseFilterQuery,
  ExpenseFilterQuerySchema,
  type ExpenseListQuery,
  ExpenseListQuerySchema,
  type ExpenseListResponse,
  type ExpenseRankingQuery,
  ExpenseRankingQuerySchema,
  type ExpenseSummaryResponse,
} from '@fiscaliza-bh/shared';
import { Controller, Get, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodValidationPipe } from '../../../common/http/zod-validation.pipe';
import { ExpenseAnalyticsService } from '../application/expense-analytics.service';
import { ExpenseSummaryService } from '../application/expense-summary.service';
import { ListExpensesService } from '../application/list-expenses.service';
import {
  ApiExpenseFilterQueries,
  ApiExpensePaginationQueries,
  ApiExpenseRankingQueries,
} from './expenses.swagger';

@ApiTags('expenses')
@Controller('api/expenses')
export class ExpensesController {
  constructor(
    private readonly listExpensesService: ListExpensesService,
    private readonly expenseSummaryService: ExpenseSummaryService,
    private readonly expenseAnalyticsService: ExpenseAnalyticsService,
  ) {}

  /**
   * Lista pagamentos e empenhos paginados (`page` e `limit`) com totais do recorte.
   */
  @Get()
  @ApiOperation({ summary: 'Lista despesas individuais com paginação por página e limite' })
  @ApiExpenseFilterQueries()
  @ApiExpensePaginationQueries()
  @ApiOkResponse({ description: 'Página de despesas com metadados de paginação e resumo' })
  @ApiBadRequestResponse({ description: 'Parâmetros inválidos ou busca direta por CPF (LGPD)' })
  listExpenses(
    @Query(new ZodValidationPipe(ExpenseListQuerySchema)) query: ExpenseListQuery,
  ): Promise<ExpenseListResponse> {
    return this.listExpensesService.execute(query);
  }

  /**
   * Retorna resumo contábil consolidado (bruto, anulações, líquido, média e extremos).
   */
  @Get('summary')
  @ApiOperation({ summary: 'Retorna resumo contábil e financeiro do recorte filtrado' })
  @ApiExpenseFilterQueries()
  @ApiOkResponse({ description: 'Resumo financeiro exato calculado com Decimal' })
  @ApiBadRequestResponse({ description: 'Parâmetros inválidos ou busca direta por CPF (LGPD)' })
  getSummary(
    @Query(new ZodValidationPipe(ExpenseFilterQuerySchema)) query: ExpenseFilterQuery,
  ): Promise<ExpenseSummaryResponse> {
    return this.expenseSummaryService.execute(query);
  }

  /**
   * Retorna série mensal ordenada cronologicamente com valor acumulado pago e participação.
   */
  @Get('by-month')
  @ApiOperation({ summary: 'Agrupa despesas por mês com série acumulada' })
  @ApiExpenseFilterQueries()
  @ApiOkResponse({ description: 'Série temporal mensal e registros sem data da métrica' })
  @ApiBadRequestResponse({ description: 'Parâmetros de filtro inválidos' })
  getByMonth(
    @Query(new ZodValidationPipe(ExpenseFilterQuerySchema)) query: ExpenseFilterQuery,
  ): Promise<ExpenseByMonthResponse> {
    return this.expenseAnalyticsService.getByMonth(query);
  }

  /**
   * Retorna ranking das Unidades Orçamentárias para a métrica selecionada.
   */
  @Get('by-agency')
  @ApiOperation({ summary: 'Agrupa despesas por órgão/Unidade Orçamentária' })
  @ApiExpenseFilterQueries()
  @ApiExpenseRankingQueries()
  @ApiOkResponse({ description: 'Ranking por órgão com deduplicação de empenho e participação %' })
  @ApiBadRequestResponse({ description: 'Parâmetros de filtro inválidos' })
  getByAgency(
    @Query(new ZodValidationPipe(ExpenseRankingQuerySchema)) query: ExpenseRankingQuery,
  ): Promise<ExpenseByAgencyResponse> {
    return this.expenseAnalyticsService.getByAgency(query);
  }

  /**
   * Retorna ranking dos principais credores com CPF mascarado segundo a LGPD.
   */
  @Get('by-supplier')
  @ApiOperation({ summary: 'Agrupa despesas por credor/fornecedor' })
  @ApiExpenseFilterQueries()
  @ApiExpenseRankingQueries()
  @ApiOkResponse({ description: 'Ranking por credor com documento mascarado' })
  @ApiBadRequestResponse({ description: 'Parâmetros de filtro inválidos' })
  getBySupplier(
    @Query(new ZodValidationPipe(ExpenseRankingQuerySchema)) query: ExpenseRankingQuery,
  ): Promise<ExpenseBySupplierResponse> {
    return this.expenseAnalyticsService.getBySupplier(query);
  }
}
