import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// Configuração dedicada aos testes de integração que exigem PostgreSQL 17 em execução.
export default defineConfig({
  test: {
    globals: false,
    environment: 'node',
    fileParallelism: false,
    include: ['tests/integration/**/*.spec.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
  plugins: [
    swc.vite({
      module: { type: 'es6' },
    }),
  ],
});
