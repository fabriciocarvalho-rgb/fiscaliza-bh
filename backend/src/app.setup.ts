/**
 * @module app.setup
 * Centraliza a configuração da aplicação HTTP NestJS (CORS e documentação OpenAPI/Swagger)
 * para ser reutilizada entre o servidor em produção (`main.ts`) e os testes de integração.
 */

import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { loadEnv } from './config/env';
import { APP_VERSION } from './health/health.controller';

/**
 * Habilita CORS, gera a especificação OpenAPI e publica o Swagger UI em `/docs`.
 */
export function configureApp(app: INestApplication): OpenAPIObject {
  const env = loadEnv();
  app.enableCors();

  const swaggerConfig = new DocumentBuilder()
    .setTitle(env.APP_NAME)
    .setDescription('Consultas auditáveis às despesas da Prefeitura de Belo Horizonte (2022+).')
    .setVersion(APP_VERSION)
    .addTag('infra', 'Verificação de disponibilidade e saúde do serviço')
    .addTag('metadata', 'Metadados da base carregada, exercícios e fontes oficiais')
    .addTag('expenses', 'Consultas determinísticas, série mensal e rankings por órgão/credor')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document);

  return document;
}
