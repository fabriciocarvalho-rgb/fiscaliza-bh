// Deve ser o primeiro import para habilitar metadados de reflexão exigidos pelos decorators do NestJS e Swagger.
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { loadEnv } from './config/env';
import { APP_VERSION } from './health/health.controller';

/**
 * Inicializa a aplicação HTTP NestJS: valida variáveis de ambiente, cria o container
 * de módulos, publica a especificação OpenAPI/Swagger em `/docs` e inicia a escuta na porta configurada.
 */
async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const app = await NestFactory.create(AppModule);

  const swaggerConfig = new DocumentBuilder()
    .setTitle(env.APP_NAME)
    .setDescription('Consultas auditáveis às despesas da Prefeitura de Belo Horizonte (2022+).')
    .setVersion(APP_VERSION)
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document);

  await app.listen(env.PORT);
}

void bootstrap();
