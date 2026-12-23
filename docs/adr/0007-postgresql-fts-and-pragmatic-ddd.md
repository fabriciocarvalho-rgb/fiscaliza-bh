# 0007 — PostgreSQL Full-Text Search e DDD tático enxuto com CQRS leve

- **Status:** Aceita
- **Data:** 2026-12-15

## Contexto

Com a base consolidada de ~707 mil movimentações da PBH importada no PostgreSQL 17, uma revisão de arquitetura apontou oportunidades de eliminar complexidade acidental antes de construir a API (`v0.2.0`) e a busca textual (`v0.3.0`):

1. Manter um cluster Elasticsearch separado para 707 mil registros adicionaria consumo relevante de RAM no Docker, mais um serviço operacional e duplicação de dados sem ganho proporcional.
2. Bibliotecas de ponte como `nestjs-zod` acoplam o pipeline de documentação OpenAPI a caminhos internos de pacotes terceiros, enquanto um pipe Zod simples resolve a validação HTTP com cerca de 20 linhas.
3. Paginação por cursor (`base64url`) agrega complexidade desnecessária para tabelas administrativas sobre snapshot histórico estático; `page` + `limit` atende de forma direta a navegação paginada na interface.
4. Concentrar SQL, regras contábeis (`decimal.js`) e validações de privacidade em um único serviço NestJS dificulta leitura, manutenção e testes de regras de negócio isolados do banco.

## Decisão

1. **Busca textual nativa no PostgreSQL (`v0.3.0`):** substituir o Elasticsearch previsto inicialmente por PostgreSQL Full-Text Search (`tsvector` + extensão `unaccent` + índice GIN), preservando apenas uma interface de busca (`SearchBackend`) caso outro motor seja necessário no futuro.
2. **DDD tático enxuto + CQRS leve com Read Models no backend:**
   - Lado de escrita/ingestão isolado em `src/ingestion/`.
   - Lado de consulta dividido em `domain/` (Value Objects `Money` e `ExpenseFilter`, regras puras de cálculo, definições de Read Models e interfaces de repositório), `application/` (serviços curtos por responsabilidade), `infrastructure/` (repositórios Drizzle executando queries agregadas que devolvem Read Models prontos) e `controllers/` (rotas HTTP finas).
3. **Zero dependências extras para validação HTTP:** utilizar apenas `zod` (já adotado) com um `ZodValidationPipe` próprio e decorators padrão do `@nestjs/swagger`.
4. **Paginação clássica:** adotar `page` e `limit` na listagem determinística de despesas (`GET /api/expenses`).

## Alternativas consideradas

- **Manter Elasticsearch 8 + serviços monolíticos NestJS** — rejeitada por aumentar custo de infraestrutura local e misturar regras de domínio com queries SQL.
- **Adotar `@nestjs/cqrs` completo com Event Sourcing** — rejeitada por adicionar cerimônia e boilerplate excessivos a um domínio analítico de leitura.
- **Adotar `nestjs-zod` + paginação por cursor** — rejeitada por fragilidade de compatibilidade com `@nestjs/swagger@11.4+` e complexidade sem ganho prático para a interface tabular.

## Consequências

- **Positivas:** stack local mais leve (apenas PostgreSQL 17 no `docker compose up`), código backend mais legível e testável sem banco para regras contábeis e LGPD, e contratos compartilhados simples em `@fiscaliza-bh/shared`.
- **Negativas / Trade-offs:** exige disciplina para manter `domain/` livre de imports de framework/ORM e atenção futura ao ajustar o índice GIN na fase `v0.3.0`.
