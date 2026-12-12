import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';

/**
 * Módulo NestJS que encapsula as rotas de saúde e diagnósticos básicos de infraestrutura.
 */
@Module({
  controllers: [HealthController],
})
export class HealthModule {}
