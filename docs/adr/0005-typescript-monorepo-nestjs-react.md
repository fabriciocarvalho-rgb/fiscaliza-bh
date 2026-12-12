# 0005 — Monorepo TypeScript com NestJS e React + Vite

- **Status:** Aceita
- **Data:** 2026-12-11

## Contexto

O projeto é uma aplicação full-stack voltada a portfólio profissional, com contratos ricos entre servidor e interface: consulta estruturada (`StructuredQuery`), valores monetários em string decimal, filtros, evidências, gráficos e exportação.

Manter backend e frontend em linguagens distintas duplicaria validações e tipos de resposta, aumentando o risco de divergência entre API e cliente.

## Decisão

Adotar um **monorepo TypeScript** gerenciado via **npm workspaces**:

- **`packages/shared` (`@fiscaliza-bh/shared`):** schemas Zod e tipos TypeScript compartilhados entre backend, frontend e scripts de dados.
- **`backend` (`@fiscaliza-bh/backend`):** **NestJS 11 + TypeScript** com arquitetura modular, Swagger OpenAPI (`/docs`), Drizzle ORM e testes com **Vitest**.
- **`frontend` (`@fiscaliza-bh/frontend`):** **React + TypeScript + Vite**, TanStack Query, ECharts, Vitest e Playwright.

## Alternativas consideradas

- **Backend em outra linguagem + geração de cliente OpenAPI** — adiciona passo de geração e não compartilha regras de validação Zod diretamente no cliente.
- **Express sem estrutura modular** — exige montar manualmente validação, injeção de dependência e documentação OpenAPI que o NestJS padroniza.
- **Next.js full-stack** — SSR desnecessário para aplicação local e menos adequado para pipelines pesados de ingestão e workers em segundo plano.

## Consequências

- ✅ Tipagem e validação compartilhadas de ponta a ponta com fonte única de verdade em `@fiscaliza-bh/shared`.
- ✅ Arquitetura NestJS modular (módulos de ingestão, busca, cálculo, IA e exportação) com separação clara de responsabilidades.
- ✅ Ambiente único baseado em Node.js 26 LTS (fixado em `.nvmrc`).
