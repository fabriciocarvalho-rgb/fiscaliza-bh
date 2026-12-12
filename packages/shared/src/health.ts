/**
 * @module health
 * Contrato compartilhado do endpoint de verificação de disponibilidade (`GET /health`).
 * Garante que backend e eventuais consumidores validem exatamente o mesmo formato de resposta.
 */

import { z } from 'zod';

/**
 * Esquema Zod que valida a carga útil retornada pelo endpoint de healthcheck da API.
 */
export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  version: z.string(),
});

/**
 * Representação tipada da resposta de disponibilidade do serviço, inferida de {@link HealthResponseSchema}.
 */
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
