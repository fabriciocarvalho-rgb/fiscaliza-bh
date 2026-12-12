import 'dotenv/config';
import { z } from 'zod';

export const EnvSchema = z.object({
  APP_NAME: z.string().default('Fiscaliza BH'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string().default('postgresql://fiscaliza:fiscaliza@localhost:5432/fiscaliza'),
  ELASTICSEARCH_URL: z.string().default('http://localhost:9200'),
  LLM_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  LLM_BASE_URL: z.string().default('http://localhost:11434/v1'),
  LLM_MODEL: z.string().default('qwen2.5:14b-instruct'),
});

export type AppEnv = z.infer<typeof EnvSchema>;

export function loadEnv(raw: NodeJS.ProcessEnv = process.env): AppEnv {
  return EnvSchema.parse(raw);
}
