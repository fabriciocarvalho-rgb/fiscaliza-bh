# 0001 — PostgreSQL 17 e Drizzle ORM como fonte de verdade

- **Status:** Aceita
- **Data:** 2026-12-11

## Contexto

O Fiscaliza BH precisa armazenar centenas de milhares de registros financeiros com cálculos determinísticos exatos, ser executável localmente por qualquer pessoa que clone o repositório (Windows, Linux e macOS ARM) e possibilitar uma demo online de baixo custo no futuro.

Além disso, o domínio exige consultas analíticas específicas — como deduplicação de valores de empenho por chave contábil composta (`ANO_EMPENHO`, `UO_EMPENHO`, `NUMERO_EMPENHO`) e agregações com `NUMERIC(19, 4)`.

## Decisão

Usar **PostgreSQL 17** como banco relacional e fonte de verdade para cálculos, filtros e agregações, acessado via **Drizzle ORM** sobre `node-postgres` (`pg`).

## Alternativas consideradas

- **Prisma ORM** — produtivo, porém gera SQL menos transparente para agregações complexas e exige etapa adicional de geração de binários/client.
- **SQL Server** — pesado (~2 GB de RAM em container), com restrições de portabilidade em processadores ARM e sem plano gratuito simples para demos futuras.
- **SQLite** — leve, porém inadequado para concorrência, busca textual em português e tipagem decimal nativa rígida.

## Consequências

- ✅ Container enxuto (~100 MB de RAM), multi-arquitetura e amplamente suportado em hospedagens gratuitas (Neon, Supabase, Render).
- ✅ Drizzle mantém SQL explícito e previsível, facilitando `DISTINCT ON`, `SUM` sobre `NUMERIC(19, 4)` e `onConflictDoNothing` para ingestão idempotente.
- ✅ Busca textual nativa do PostgreSQL (`tsvector`, `unaccent`, `pg_trgm`) serve como implementação alternativa na interface `SearchBackend` caso o Elasticsearch esteja desativado.
- ⚠️ Consultas de busca textual específicas de PostgreSQL ficam isoladas na implementação `PostgresFtsBackend`.
