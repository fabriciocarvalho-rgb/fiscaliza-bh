import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { HealthResponse } from '@fiscaliza-bh/shared';

export const APP_VERSION = '0.0.1';

@ApiTags('infra')
@Controller('health')
export class HealthController {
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
