import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { DomainErrorFilter } from './common/http/domain-error.filter';
import { DatabaseModule } from './db/database.module';
import { HealthModule } from './health/health.module';
import { ExpensesModule } from './modules/expenses/expenses.module';
import { MetadataModule } from './modules/metadata/metadata.module';

/**
 * Módulo raiz da API NestJS do Fiscaliza BH, onde são compostos os módulos de infraestrutura e domínio.
 */
@Module({
  imports: [DatabaseModule, HealthModule, MetadataModule, ExpensesModule],
  providers: [
    {
      provide: APP_FILTER,
      useClass: DomainErrorFilter,
    },
  ],
})
export class AppModule {}
