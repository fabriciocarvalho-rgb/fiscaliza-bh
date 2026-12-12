/**
 * @module tests/unit/health.controller
 * Suíte unitária do módulo de saúde (`HealthController`) e da validação padrão de variáveis de ambiente (`loadEnv`).
 */

import 'reflect-metadata';
import { HealthResponseSchema } from '@fiscaliza-bh/shared';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../src/config/env';
import { APP_VERSION, HealthController } from '../../src/health/health.controller';

describe('HealthController', () => {
  it('retorna status ok e versão válida segundo o contrato compartilhado', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
    }).compile();

    const controller = moduleRef.get(HealthController);
    const payload = controller.getHealth();

    expect(HealthResponseSchema.parse(payload)).toEqual({
      status: 'ok',
      version: APP_VERSION,
    });
  });

  it('valida valores padrão das variáveis de ambiente', () => {
    const env = loadEnv({});

    expect(env.PORT).toBe(3000);
    expect(env.LLM_ENABLED).toBe(false);
    expect(env.APP_NAME).toBe('Fiscaliza BH');
  });
});
