// Deve ser o primeiro import para habilitar metadados de reflexão exigidos pelos decorators do NestJS e Swagger.
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { loadEnv } from './config/env';

/**
 * Inicializa a aplicação HTTP NestJS: valida variáveis de ambiente, cria o container
 * de módulos, aplica CORS + Swagger em `/docs` e inicia a escuta na porta configurada.
 */
async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const app = await NestFactory.create(AppModule);
  configureApp(app);

  await app.listen(env.PORT);
}

void bootstrap();
