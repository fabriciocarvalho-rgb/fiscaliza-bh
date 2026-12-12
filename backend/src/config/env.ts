/**
 * @module config/env
 * Centraliza o carregamento e a validação estrita das variáveis de ambiente da aplicação via Zod.
 * Garante que a API falhe imediatamente na inicialização caso alguma configuração seja inválida.
 */

import 'dotenv/config';
import { z } from 'zod';

/**
 * Esquema Zod das variáveis de ambiente suportadas pelo backend.
 *
 * Grupos de configuração:
 * - **Aplicação**: `APP_NAME`, `NODE_ENV` e `PORT`.
 * - **PostgreSQL**: `DATABASE_URL` (fonte de verdade relacional das despesas).
 * - **Elasticsearch**: `ELASTICSEARCH_URL` (mecanismo de busca textual BM25).
 * - **LLM local**: `LLM_ENABLED`, `LLM_BASE_URL` e `LLM_MODEL` (tradução opcional de perguntas).
 */
export const EnvSchema = z.object({
  APP_NAME: z.string().default('Fiscaliza BH'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string().default('postgresql://fiscaliza:fiscaliza@localhost:5432/fiscaliza'),
  ELASTICSEARCH_URL: z.string().default('http://localhost:9200'),
  // Usa enum literal em vez de `z.coerce.boolean()`, pois em JS `Boolean('false')` resulta em `true`.
  LLM_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  LLM_BASE_URL: z.string().default('http://localhost:11434/v1'),
  LLM_MODEL: z.string().default('qwen2.5:14b-instruct'),
});

/**
 * Tipo inferido das variáveis de ambiente já validadas e normalizadas.
 */
export type AppEnv = z.infer<typeof EnvSchema>;

/**
 * Lê e valida um mapa de variáveis de ambiente contra {@link EnvSchema}.
 *
 * @param raw Objeto de variáveis brutas (padrão: `process.env`).
 * @returns Configuração validada com valores padrão aplicados quando ausentes.
 * @throws {z.ZodError} Caso qualquer variável possua valor fora do formato ou intervalo esperado.
 */
export function loadEnv(raw: NodeJS.ProcessEnv = process.env): AppEnv {
  return EnvSchema.parse(raw);
}
