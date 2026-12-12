import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { HealthResponse } from '@fiscaliza-bh/shared';

/**
 * Versão semântica corrente da API exposta na documentação OpenAPI e no endpoint `/health`.
 */
export const APP_VERSION = '0.0.1';

/**
 * Controlador responsável pelo endpoint de verificação de disponibilidade do serviço (`GET /health`).
 * Utilizado por probes de infraestrutura (Docker/CI) e aderente ao contrato `@fiscaliza-bh/shared`.
 */
@ApiTags('infra')
@Controller('health')
export class HealthController {
  /**
   * Retorna o estado atual de operacionalidade e a versão da aplicação.
   *
   * @returns Carga útil compatível com {@link HealthResponse}.
   */
  @Get()
  @ApiOperation({ summary: 'Verifica disponibilidade do serviço' })
  @ApiOkResponse({
    description: 'Aplicação operacional',
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', example: 'ok' },
        version: { type: 'string', example: APP_VERSION },
      },
      required: ['status', 'version'],
    },
  })
  getHealth(): HealthResponse {
    return {
      status: 'ok',
      version: APP_VERSION,
    };
  }
}
