import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: false,
    environment: 'node',
    include: ['tests/unit/**/*.spec.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // Exclui o entrypoint HTTP porque apenas inicializa o servidor NestJS e o Swagger.
      exclude: ['src/main.ts'],
    },
  },
  plugins: [
    // SWC substitui o esbuild padrão para preservar decorators e emitDecoratorMetadata exigidos pelo NestJS.
    swc.vite({
      module: { type: 'es6' },
    }),
  ],
});
