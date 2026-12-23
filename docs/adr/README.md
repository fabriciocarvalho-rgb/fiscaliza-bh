# Architecture Decision Records (ADRs)

Registros curtos das decisões técnicas relevantes do projeto: contexto, decisão e consequências. Formato inspirado em [Michael Nygard](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions).

| #                                                     | Decisão                                                                   | Status |
| ----------------------------------------------------- | ------------------------------------------------------------------------- | ------ |
| [0001](0001-postgresql-and-drizzle.md)                | PostgreSQL 17 e Drizzle ORM como fonte de verdade                         | Aceita |
| [0002](0002-decimal-js-for-monetary-values.md)        | `decimal.js` e `NUMERIC(19, 4)` para valores monetários                   | Aceita |
| [0003](0003-llm-never-generates-sql.md)               | O LLM nunca gera SQL; produz consulta estruturada validada                | Aceita |
| [0004](0004-local-llm-outside-docker.md)              | LLM local executado fora do Docker por padrão                             | Aceita |
| [0005](0005-typescript-monorepo-nestjs-react.md)      | Monorepo TypeScript com NestJS e React + Vite                             | Aceita |
| [0006](0006-ckan-consolidated-expenses-multi-year.md) | Adoção da Despesa Consolidada do CKAN e ampliação multi-exercício (2022+) | Aceita |
| [0007](0007-postgresql-fts-and-pragmatic-ddd.md)      | PostgreSQL Full-Text Search e DDD tático enxuto com CQRS leve             | Aceita |

Novos ADRs: copie [`template.md`](template.md) e use o próximo número.
