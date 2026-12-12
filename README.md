# Fiscaliza BH

> Consulte as despesas da Prefeitura de Belo Horizonte (2022 em diante — mais de 700 mil registros oficiais) usando filtros ou linguagem natural, com cálculos auditáveis e vínculo direto com a fonte oficial.

🇺🇸 [Read in English](README.en.md)

> [!NOTE]
> 🚧 **Projeto em desenvolvimento.** Acompanhe o progresso pelos [milestones](../../milestones) e pela [especificação técnica](docs/specification.md).

## O problema

Os dados de execução orçamentária da PBH são públicos, mas o arquivo consolidado ultrapassa 600 MB e possui particularidades contábeis do SIAFIC (como repetição do valor empenhado em liquidações parciais, transição de fontes em 2023 e datas em formato americano). Perguntas simples como _"quanto a prefeitura pagou com limpeza urbana ou decoração natalina e como isso evoluiu desde 2022?"_ exigem tratamento técnico cuidadoso para não distorcer somas.

## A proposta

O Fiscaliza BH importa a base oficial **Despesa Consolidada, em Tempo Real** da Secretaria Municipal de Fazenda (`dados.pbh.gov.br`), normaliza os registros de todos os exercícios disponíveis (2022–2026+) e permite consultá-los por filtros ou por perguntas em português. Cada resposta mostra **quais registros entraram no cálculo, a chave contábil e a linha exata no arquivo oficial**.

Para atualizar o sistema com novos exercícios ou snapshots publicados pela PBH, basta um único comando (`npm run data:download -- --update-manifest`).

## Regra central

```
A IA interpreta.  O backend valida.  O banco calcula.
O Elasticsearch recupera.  A interface mostra as evidências.
```

O modelo de linguagem **nunca** calcula valores nem gera SQL: ele apenas traduz a pergunta para uma consulta estruturada, que é validada antes de ser executada.

## Arquitetura

```mermaid
flowchart LR
    A["CSV Oficial PBH (CKAN 2022+)"] --> B["Pipeline de importação (Node.js)"]
    B --> C[("PostgreSQL - fonte de verdade")]
    B --> D[("Elasticsearch - BM25")]
    F["Frontend React + TS"] --> E["API NestJS"]
    E --> C
    E --> D
    E --> G["LLM local (opcional)"]
    G -. "consulta estruturada (JSON Schema)" .-> E
```

## Stack

| Camada    | Tecnologias                                                       |
| --------- | ----------------------------------------------------------------- |
| Monorepo  | TypeScript, npm workspaces, `@fiscaliza-bh/shared` (Zod)          |
| Backend   | Node.js, NestJS, Drizzle ORM, `decimal.js`, OpenAPI               |
| Dados     | PostgreSQL 17, Elasticsearch 8                                    |
| IA        | LLM local (Ollama / llama.cpp), saída estruturada por JSON Schema |
| Frontend  | React, TypeScript, Vite, TanStack Query, ECharts                  |
| Qualidade | Vitest, Playwright, ESLint, Prettier, GitHub Actions              |
| Infra     | Docker Compose                                                    |

## Documentação e decisões técnicas

- [Especificação técnica v1.0](docs/specification.md)
- [Dicionário de dados e perfilamento empírico (2022–2026)](docs/data-dictionary.md)
- [Registros de decisão de arquitetura (ADRs)](docs/adr/README.md)

## Roadmap

| Release | Entrega                                                                    | Status |
| ------- | -------------------------------------------------------------------------- | ------ |
| Fase 0  | Manifesto SHA-256, download em streaming e dicionário de dados (2022–2026) | ✅     |
| v0.1.0  | Importação idempotente da base oficial no PostgreSQL                       | ✅     |
| v0.2.0  | API de consultas determinísticas multi-exercício                           | ⏳     |
| v0.3.0  | Busca textual e interface com gráficos                                     | ⏳     |
| v0.4.0  | Perguntas em linguagem natural                                             | ⏳     |
| v0.5.0  | Evidências, exportação CSV/PDF e proteção LGPD                             | ⏳     |
| v1.0.0  | Avaliação com 50 perguntas e vídeo demonstrativo                           | ⏳     |

## Aviso

O Fiscaliza BH é uma ferramenta de consulta e análise baseada em dados públicos. Os resultados dependem da qualidade, da atualização e da estrutura das fontes oficiais. A aplicação não substitui a consulta ao Portal da Transparência da Prefeitura de Belo Horizonte e não faz qualquer juízo sobre a regularidade das despesas.

## Licença

Código sob licença [MIT](LICENSE). Os dados pertencem à Prefeitura de Belo Horizonte e seguem a licença do portal de dados abertos de origem.
