import eslint from '@eslint/js';
import eslintConfigPrettier from 'eslint-config-prettier';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      '.swc-cache/**',
      'data/**',
      'logs/**',
      'frontend/**',
    ],
  },
  eslint.configs.recommended,
  // Habilita regras estritas baseadas no TypeChecker para capturar erros de tipo em tempo de lint.
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // Permite classes vazias decoradas, padrão idiomático em módulos do NestJS (ex.: AppModule).
      '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
      '@typescript-eslint/restrict-template-expressions': [
        'error',
        { allowNumber: true, allowBoolean: true },
      ],
    },
  },
  {
    // Desativa checagens baseadas em tipos para arquivos JavaScript de configuração (ex.: este arquivo).
    files: ['**/*.{js,mjs,cjs}'],
    ...tseslint.configs.disableTypeChecked,
  },
  eslintConfigPrettier,
);
