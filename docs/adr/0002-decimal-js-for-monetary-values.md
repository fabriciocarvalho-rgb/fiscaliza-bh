# 0002 — `decimal.js` e `NUMERIC(19, 4)` para valores monetários

- **Status:** Aceita
- **Data:** 2026-12-11

## Contexto

O projeto exige tolerância de **zero centavo** nos cálculos determinísticos. O tipo `number` do JavaScript/TypeScript usa ponto flutuante binário IEEE 754 e não representa exatamente frações decimais:

```ts
0.1 + 0.2; // 0.30000000000000004
```

Somando dezenas de milhares de pagamentos públicos, esses erros se acumulam e invalidam auditorias financeiras.

## Decisão

- **Backend (Node.js/TypeScript):** todo valor monetário é tratado com `Decimal` da biblioteca `decimal.js`, construído sempre a partir de `string` — nunca de `number`.
- **PostgreSQL:** colunas monetárias são `NUMERIC(19, 4)`. O driver `pg` devolve colunas `NUMERIC` nativamente como `string`, preservando exatidão sem conversão implícita para `number`.
- **API (JSON):** valores monetários trafegam como **string** (`"1234.5600"`), validados pelos schemas Zod em `@fiscaliza-bh/shared`.
- **Frontend:** apenas formata a string para exibição (`Intl.NumberFormat('pt-BR')`); não faz aritmética monetária no navegador.
- **Parsing:** formato brasileiro (`1.234,56`, `28909,87`) normalizado e validado por função dedicada e coberta por testes unitários.

## Alternativas consideradas

- **Inteiros em centavos (`bigint`)** — exatos, porém aumentam atrito com `JSON.stringify` e exigem escala fixa de 2 casas mesmo se a fonte apresentar maior granularidade.
- **`number` com `toFixed(2)` no final** — mascara erro acumulado; incompatível com auditoria contábil.

## Consequências

- ✅ Somas reproduzíveis, auditáveis e sem erro de representação binária ponta a ponta.
- ✅ Regra clara de revisão de código: nenhum `number` representa dinheiro no domínio ou na API.
- ⚠️ Bibliotecas de gráficos no frontend convertem para `number` apenas no momento da plotagem visual, mantendo os totais exibidos vindos diretamente das strings calculadas no banco.
