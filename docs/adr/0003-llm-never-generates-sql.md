# 0003 — O LLM nunca gera SQL; produz consulta estruturada validada

- **Status:** Aceita
- **Data:** 2026-12-11

## Contexto

Abordagens "text-to-SQL" deixam o modelo escrever consultas executáveis. Isso traz riscos:

- **Segurança:** injeção de comandos, acesso a tabelas indevidas, alteração de dados.
- **Correção:** o modelo pode errar joins, filtros ou regras contábeis (como repetição de empenho) sem que o erro seja visível.
- **Auditabilidade:** difícil explicar ao cidadão o que foi realmente executado.

## Decisão

1. O modelo produz apenas um objeto `StructuredQuery` (período, termos, órgão, fornecedor, métrica, agrupamento, ordenação, limite).
2. `StructuredQuerySchema` é definido em **Zod** no pacote compartilhado `@fiscaliza-bh/shared`; seu **JSON Schema** é usado:
   - como **restrição de decodificação** no LLM (structured output / gramática), garantindo JSON sintaticamente válido;
   - como **validação estrita** no backend NestJS, garantindo valores permitidos (métricas e campos em listas fechadas, período dentro dos exercícios carregados).
3. O backend traduz a consulta validada para queries parametrizadas via Drizzle ORM.
4. A consulta estruturada é exibida ao usuário no painel "Ver detalhes da análise".

## Alternativas consideradas

- **Text-to-SQL com usuário somente leitura** — reduz o risco de escrita, mas não garante correção contábil nem auditabilidade.
- **Function calling livre** — semelhante, porém mais dependente do suporte específico de cada servidor de inferência.

## Consequências

- ✅ Superfície de ataque mínima: o LLM não tem acesso ao banco nem executa código.
- ✅ Testável: cada pergunta da avaliação tem filtros esperados comparáveis à `StructuredQuery`.
- ✅ O sistema funciona sem IA (os filtros da interface geram o mesmo contrato `StructuredQuery`).
- ⚠️ Perguntas que não cabem no schema são tratadas como fora do escopo (RF12) — limitação intencional.
