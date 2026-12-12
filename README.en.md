# Fiscaliza BH

> Query the expenses of the City of Belo Horizonte, Brazil (2022 onwards — over 700,000 official records) using filters or natural language, with auditable calculations linked directly to the official source.

🇧🇷 [Leia em português](README.md)

> [!NOTE]
> 🚧 **Work in progress.** Follow the progress through the [milestones](../../milestones) and the [technical specification](docs/specification.md) (in Portuguese).

## The problem

Belo Horizonte's budget execution data is public, but the consolidated CSV exceeds 600 MB and carries SIAFIC accounting nuances (such as repeated commitment amounts across partial settlements, a 2023 funding-source schema transition, and US-formatted dates paired with Brazilian decimals). Simple questions like _"how much did the city spend on urban cleaning or Christmas decorations and how did it evolve since 2022?"_ require careful data engineering to avoid distorted totals.

## The solution

Fiscaliza BH ingests the official **Consolidated Expenses** dataset published by the Municipal Finance Secretariat (`dados.pbh.gov.br`), normalizes all available fiscal years (2022–2026+) and lets users explore them through structured filters or natural-language questions in Portuguese. Every answer shows **which records were included, their accounting keys and exact source line numbers**.

Updating the dataset when new fiscal years or daily snapshots are published takes a single command (`npm run data:download -- --update-manifest`).

## Core rule

```
The AI interprets.  The backend validates.  The database calculates.
Elasticsearch retrieves.  The interface shows the evidence.
```

The language model **never** computes amounts or writes SQL: it only translates the question into a structured query, which is validated before execution.

## Architecture

```mermaid
flowchart LR
    A["Official PBH CSV (CKAN 2022+)"] --> B["Import pipeline (Node.js)"]
    B --> C[("PostgreSQL - source of truth")]
    B --> D[("Elasticsearch - BM25")]
    F["React + TS frontend"] --> E["NestJS API"]
    E --> C
    E --> D
    E --> G["Local LLM (optional)"]
    G -. "structured query (JSON Schema)" .-> E
```

## Stack

| Layer    | Technologies                                                  |
| -------- | ------------------------------------------------------------- |
| Monorepo | TypeScript, npm workspaces, `@fiscaliza-bh/shared` (Zod)      |
| Backend  | Node.js, NestJS, Drizzle ORM, `decimal.js`, OpenAPI           |
| Data     | PostgreSQL 17, Elasticsearch 8                                |
| AI       | Local LLM (Ollama / llama.cpp), JSON Schema structured output |
| Frontend | React, TypeScript, Vite, TanStack Query, ECharts              |
| Quality  | Vitest, Playwright, ESLint, Prettier, GitHub Actions          |
| Infra    | Docker Compose                                                |

## Documentation & architecture decisions

- [Technical specification v1.0](docs/specification.md) (PT)
- [Data dictionary & empirical profiling (2022–2026)](docs/data-dictionary.md) (PT)
- [Architecture Decision Records (ADRs)](docs/adr/README.md) (PT)

## Roadmap

| Release | Deliverable                                                          | Status |
| ------- | -------------------------------------------------------------------- | ------ |
| Phase 0 | SHA-256 manifest, streaming downloader & data dictionary (2022–2026) | ✅     |
| v0.1.0  | Idempotent PostgreSQL import pipeline                                | ⏳     |
| v0.2.0  | Multi-year deterministic query API                                   | ⏳     |
| v0.3.0  | Full-text search and UI with charts                                  | ⏳     |
| v0.4.0  | Natural-language questions                                           | ⏳     |
| v0.5.0  | Evidence view, CSV/PDF export & LGPD masking                         | ⏳     |
| v1.0.0  | 50-question evaluation and demo video                                | ⏳     |

## Disclaimer

Fiscaliza BH is a query and analysis tool based on public data. Results depend on the quality, freshness and structure of the official sources. It does not replace the official Transparency Portal of the City of Belo Horizonte and makes no judgment about the regularity of any expense.

## License

Code licensed under [MIT](LICENSE). The data belongs to the City of Belo Horizonte and follows the license of its open data portal.
