import { Module } from '@nestjs/common';
import { HealthModule } from './health/health.module';

/**
 * Módulo raiz da API NestJS do Fiscaliza BH, onde são compostos os módulos de infraestrutura e domínio.
 */
@Module({
  imports: [HealthModule],
})
export class AppModule {}
