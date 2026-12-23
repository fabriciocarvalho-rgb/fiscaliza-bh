/**
 * @module modules/expenses/expenses.module
 * Módulo NestJS que conecta controlador REST, serviços de aplicação e repositório Drizzle.
 */

import { Module } from '@nestjs/common';
import { ExpenseAnalyticsService } from './application/expense-analytics.service';
import { ExpenseSummaryService } from './application/expense-summary.service';
import { ListExpensesService } from './application/list-expenses.service';
import { ExpensesController } from './controllers/expenses.controller';
import { EXPENSE_READ_REPOSITORY } from './domain/expense-read.repository';
import { DrizzleExpenseReadRepository } from './infrastructure/drizzle-expense-read.repository';

@Module({
  controllers: [ExpensesController],
  providers: [
    ListExpensesService,
    ExpenseSummaryService,
    ExpenseAnalyticsService,
    {
      provide: EXPENSE_READ_REPOSITORY,
      useClass: DrizzleExpenseReadRepository,
    },
  ],
  exports: [ListExpensesService, ExpenseSummaryService, ExpenseAnalyticsService],
})
export class ExpensesModule {}
