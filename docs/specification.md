# Fiscaliza BH — Especificação técnica e de produto

| Campo           | Valor                                                                        |
| --------------- | ---------------------------------------------------------------------------- |
| Status          | Especificação técnica — pronta para implementação                            |
| Versão          | 1.0                                                                          |
| Data            | 2026-12-11                                                                   |
| Tipo            | Projeto de portfólio full-stack com execução local e vídeo demonstrativo     |
| Domínio         | Transparência pública e análise de despesas municipais                       |
| Fonte oficial   | Portal CKAN de Dados Abertos da PBH (`despesa-consolidada-em-tempo-real`)    |
| Período coberto | Multi-exercício: **2022 em diante** (2022–2026+ conforme publicação oficial) |

---

## 1. Visão do projeto

O Fiscaliza BH é uma aplicação full-stack local que permite consultar, por filtros tradicionais ou por linguagem natural, as despesas da Prefeitura de Belo Horizonte a partir do exercício de **2022** (cobrindo 2022–2026+ e novos exercícios publicados na mesma base oficial).

Perguntas que o sistema deve responder:

- Quanto foi pago com decoração natalina em 2025?
- Como evoluíram os gastos da Saúde entre 2022 e 2026?
- Quais foram os maiores fornecedores em 2025?
- Qual órgão realizou mais pagamentos?
- Como os pagamentos se distribuíram ao longo dos meses e anos?
- Quanto foi pago a determinado fornecedor?
- Quais despesas foram consideradas para chegar ao total?

A inteligência artificial interpreta a pergunta e sugere uma consulta estruturada. O backend valida essa consulta. Os valores são calculados pelo banco de dados sobre os dados importados — **nunca pelo modelo de linguagem**.

Cada resultado apresenta os registros utilizados, o arquivo oficial de origem, a linha de origem e o link oficial do conjunto de dados.

## 2. Objetivos

### 2.1 Objetivo principal

Criar uma aplicação de transparência pública que permita consultar despesas da PBH (2022 em diante) usando filtros ou linguagem natural, com cálculos auditáveis e vínculo com os dados oficiais.

### 2.2 Objetivos técnicos

- Importar o conjunto oficial consolidado de despesas da PBH (`dados_abertos_despesas_a_partir_2022.csv`, 707+ mil registros).
- Preservar metadados e integridade SHA-256 no manifesto versionado (`data/manifests/pbh-expenses.json`).
- Normalizar datas (`MM/DD/YYYY`), valores (`decimal.js`), identificadores e textos.
- Respeitar a granularidade contábil da fonte (deduplicação de `VALOR_EMPENHO` por chave de empenho; soma direta de `VALOR_ORDEM_PAGAMENTO`).
- Armazenar os dados normalizados em **PostgreSQL 17** com **Drizzle ORM**.
- Indexar os registros no Elasticsearch.
- Permitir consultas sem IA por filtros e busca textual.
- Permitir consultas em linguagem natural (incluindo comparações entre exercícios).
- Gerar filtros estruturados validados a partir das perguntas (via Zod + JSON Schema).
- Calcular valores com precisão decimal exata.
- Exibir as evidências utilizadas em cada resposta.
- Exportar resultados em CSV e PDF.
- Disponibilizar execução local por Docker Compose.
- Criar uma avaliação com 50 perguntas verificadas.

### 2.3 Objetivos de portfólio

O projeto deve demonstrar:

- monorepo TypeScript (`@fiscaliza-bh/shared`, `backend`, `frontend`) compartilhando contratos e schemas Zod de ponta a ponta;
- ingestão em streaming e tratamento de dados públicos reais em Node.js/TypeScript;
- backend estruturado em **NestJS + TypeScript** com **Drizzle ORM**;
- frontend em **React + TypeScript + Vite** (TanStack Query e ECharts);
- modelagem relacional em PostgreSQL;
- busca textual com Elasticsearch;
- integração com modelo de linguagem local e saída estruturada garantida por JSON Schema;
- cálculos financeiros auditáveis com `decimal.js` e `NUMERIC(19, 4)`;
- testes automatizados (unitários com Vitest, integração, ponta a ponta com Playwright) e CI;
- documentação técnica e registros de decisão (ADRs);
- preocupação com rastreabilidade, privacidade (LGPD) e limitações da IA;
- fluxo de trabalho profissional no GitHub (issues, PRs, releases).

## 3. Escopo

### 3.1 Incluído na v1.0

- Todos os registros e exercícios presentes no CSV oficial consolidado da PBH (**2022 em diante**).
- Todas as Unidades Orçamentárias (administração direta e indireta), credores e objetos de despesa (`JUSTIFICATIVA_SUCINTA`) presentes no arquivo.
- Valor pago (`VALOR_ORDEM_PAGAMENTO`) como métrica principal; empenhado (deduplicado por empenho), liquidado e valores anulados.
- Busca textual no objeto da despesa e classificações orçamentárias (BM25).
- Filtros por exercício/período, órgão, fornecedor e faixa de valor.
- Agregações por órgão, ano, mês e fornecedor.
- Perguntas em linguagem natural (português brasileiro).
- Expansão de termos por dicionário de regras e por IA.
- Relevância determinística (alta / média / baixa) por score e regras.
- Consulta estruturada visível ao usuário.
- Fontes e links oficiais.
- Exportação em CSV e PDF.
- Interface sem autenticação.
- Execução local com Docker Compose.

### 3.2 Planejado para v1.1+

- Embeddings locais e busca híbrida (BM25 + vetorial).
- Classificação de relevância por LLM com justificativa.
- Demo online sem IA (somente filtros e busca).

### 3.3 Fora do escopo

Bases externas de licitações/contratos/obras não contidas no CSV consolidado, convênios, receitas, exercícios anteriores a 2022 não incluídos na fonte, scraping/atualização automática em tempo real, painel administrativo, login, histórico por usuário, API pública para terceiros, escrita de dados da PBH e **inferências sobre corrupção ou irregularidade**.

## 4. Fontes oficiais

A fonte oficial é o conjunto **Despesa Consolidada, em Tempo Real** publicado pela Secretaria Municipal de Fazenda (SMFA) no portal CKAN da PBH (`https://dados.pbh.gov.br/dataset/despesa-consolidada-em-tempo-real`):

1. `dados_abertos_despesas_a_partir_2022.csv` — registros de execução orçamentária de 2022 em diante (63 colunas).
2. `dicionario-de-dados-despesas-v4.pdf` — dicionário oficial de campos da PBH.

### 4.1 Distribuição e atualização dos arquivos

- Os arquivos originais **não** são versionados no Git (`data/raw/` é ignorado).
- O repositório versiona o manifesto [`data/manifests/pbh-expenses.json`](../data/manifests/pbh-expenses.json) com URL oficial, tamanho, contagem de linhas e hash SHA-256 do snapshot auditado.
- O script [`scripts/download-data.ts`](../scripts/download-data.ts) baixa os arquivos em streaming e verifica o SHA-256 (com opção `--update-manifest` para adotar novos snapshots diários/anuais publicados pela PBH, permitindo atualizar anos futuros com um único comando).
- Um snapshot congelado compactado (`.csv.gz`) poderá ser anexado a uma GitHub Release (`data-v1`) para garantir reprodutibilidade exata da suíte de avaliação.
- Recortes pequenos (fixtures) ficam em `backend/tests/fixtures/` para os testes automatizados.
- A aplicação **não** faz scraping em tempo de execução.

### 4.2 Metadados no manifesto

```json
{
  "id": "consolidated_expenses_csv",
  "role": "primary_data",
  "file_name": "dados_abertos_despesas_a_partir_2022.csv",
  "source_url": "https://ckan.pbh.gov.br/dataset/.../dados_abertos_despesas_a_partir_2022.csv",
  "size_bytes": 666827329,
  "sha256": "...",
  "row_count": 707475
}
```

## 5. Órgãos e entidades

A v1 importa todas as Unidades Orçamentárias (`UO` / `NOME_UO`) presentes no CSV consolidado (~63 UOs distintas entre 2022 e 2026, abrangendo secretarias, fundos e entidades da administração indireta como HOB, PRODABEL, SUDECAP, SLU, BHTRANS, BELOTUR, FMC, FPMZB, URBEL e BHPREV). Entidades fora do orçamento consolidado no SIAFIC não são preenchidas por suposição.

> O sistema cobre todos os registros publicados no conjunto oficial _Despesa Consolidada, em Tempo Real_ da PBH (2022+), e não uma promessa genérica de cobrir todas as bases existentes no Portal da Transparência.

## 6. Camadas de dados

| Camada      | Conteúdo                      | Regras                                                                                                               |
| ----------- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Bruta       | Arquivo oficial sem alteração | SHA-256, URL oficial, competência; permite reprocessar                                                               |
| Normalizada | Registros no modelo interno   | Datas ISO, `NUMERIC(19,4)`, documento sem pontuação (mantendo original), textos originais + normalizados, `row_hash` |
| Enriquecida | Produzida pelo sistema        | Tokens, termos expandidos, relevância, categoria temática, justificativa. **Nunca substitui o valor original**       |

## 7. Modelo financeiro

### 7.1 Métricas

Total pago, empenhado (deduplicado por empenho) e liquidado; valores anulados; quantidade, média, máximo e mínimo de pagamentos; totais por órgão, fornecedor, ano e mês; participação percentual; comparação entre órgãos e exercícios; evolução acumulada mensal.

Métrica padrão: `paid_amount` (valor pago).

### 7.2 "Quanto foi gasto?"

Sem métrica explícita, usa-se o valor pago, informado na resposta:

> Considerando os pagamentos registrados na base, foram identificados R$ X.

Se a pergunta mencionar "empenhado" ou "liquidado", usa-se a métrica correspondente (respeitando a deduplicação por chave de empenho quando aplicável).

### 7.3 Valores negativos, estornos e cancelamentos

Registros de anulação (`VALOR_EMPENHO_ANULADO`, `VALOR_LIQUIDACAO_ANULADO`) e eventuais valores negativos são preservados e apresentados separadamente quando identificáveis. A resposta diferencia valor bruto, anulações/estornos e valor líquido. Nenhum registro é removido sem justificativa registrada. As regras exatas de cálculo são definidas após a Fase 0 e **cobertas por testes antes de chegar à interface**.

### 7.4 Precisão monetária

- Backend (TypeScript): biblioteca `decimal.js` (`Decimal`), sempre construída a partir de `string` — nunca `Number` para somas ou cálculos financeiros.
- PostgreSQL: `NUMERIC(19, 4)` (o driver `pg` devolve colunas `NUMERIC` como `string`, preservando precisão exata).
- JSON da API: valores monetários serializados como **string** (`"1234.5600"`) para evitar perda IEEE 754 no cliente.
- Frontend: formatação via `Intl.NumberFormat('pt-BR')` a partir da string; sem aritmética monetária no navegador.
- Tolerância de erro: **zero centavo**.

## 8. Modelo de dados inicial

Nomes de tabelas e colunas em inglês no schema Drizzle (`backend/src/db/schema.ts`). A estrutura final será ajustada após o perfilamento da Fase 0 — **campos inexistentes não serão fabricados**.

### 8.1 `source_files`

```
id, file_name, source_url, release_url, local_path, sha256,
downloaded_at, imported_at, row_count, status, error_message
```

### 8.2 `expenses`

```
id, source_file_id, row_hash (UNIQUE), fiscal_year,
commitment_year, commitment_uo_code, commitment_number, commitment_date,
committed_amount, committed_cancelled_amount,
settlement_year, settlement_uo_code, settlement_number, settlement_date,
settled_amount, settled_cancelled_amount,
payment_order_year, payment_order_number, payment_date, paid_amount,
uo_code, uo_name, ua_code, ua_name,
supplier_name, supplier_document, supplier_document_masked, supplier_type (PJ/PF),
description_raw, description_normalized,
funding_source_code, funding_source_name,
source_row_number, created_at
```

### 8.3 Auditoria de consultas

Não há histórico de consultas por usuário. Em desenvolvimento, cada execução gera uma linha em `logs/queries.jsonl` com: `execution_id`, pergunta, consulta estruturada, filtros, termos, métrica, quantidade de registros, resultado, fontes, modelo e timestamp. Usado para depuração e para a avaliação.

## 9. Arquitetura

Monólito modular local em monorepo TypeScript.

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

### 9.1 Componentes

| Componente           | Tecnologia                                                                        |
| -------------------- | --------------------------------------------------------------------------------- |
| Monorepo / Contratos | npm workspaces, `@fiscaliza-bh/shared` (Zod + tipos compartilhados)               |
| Frontend             | React, TypeScript, Vite, TanStack Query, ECharts, Vitest, Playwright              |
| Backend              | Node.js 26 LTS, TypeScript, NestJS 11, Zod, Drizzle ORM, `decimal.js`             |
| Banco relacional     | PostgreSQL 17                                                                     |
| Busca                | Elasticsearch 8 (principal); PostgreSQL FTS (alternativa)                         |
| LLM                  | Ollama ou llama.cpp nativo, API compatível com OpenAI (`openai` SDK); modelo Qwen |
| Empacotamento        | Docker Compose com perfis                                                         |
| Qualidade            | ESLint, Prettier, `tsc --noEmit`, Vitest, Playwright, GitHub Actions              |

### 9.2 Responsabilidades: PostgreSQL × Elasticsearch

- **PostgreSQL** é a fonte de verdade para cálculos, filtros estruturados e agregações.
- **Elasticsearch** recupera candidatos por texto (BM25), ordena documentos e, no futuro, suporta busca semântica.
- Os valores agregados **nunca** dependem exclusivamente do Elasticsearch: o ES devolve IDs, o PostgreSQL soma.
- A busca é acessada pela interface `SearchBackend`, com implementações `ElasticsearchBackend` e `PostgresFtsBackend`.

## 10. Pipeline de importação

### 10.1 Processo

1. Baixar/abrir o arquivo e verificar o SHA-256 contra o manifesto.
2. Ler o cabeçalho em streaming (`utf-8-sig`, separador `;`, sem quoting CSV).
3. Validar as 63 colunas esperadas.
4. Normalizar datas (`MM/DD/YYYY HH:MM:SS` → ISO), textos e identificadores.
5. Converter valores monetários brasileiros (`1234,56`) para string decimal exata (`Decimal`).
6. Calcular o `row_hash` determinístico.
7. Validar campos obrigatórios.
8. Gravar em PostgreSQL em lotes (upsert idempotente por `row_hash`).
9. Indexar no Elasticsearch em bulk.
10. Gerar relatório de importação (linhas, erros, totais por exercício).

### 10.2 Validações mínimas

Arquivo acessível e com hash esperado; extensão esperada; cabeçalho identificado; colunas financeiras reconhecidas; datas válidas ou explicitamente nulas; valores convertíveis; duplicidades explicadas; contagem de linhas registrada; soma por exercício para conferência; erros por linha registrados sem interromper o restante.

### 10.3 Idempotência

Executar o mesmo arquivo duas vezes não duplica registros. Mecanismos: hash do arquivo, hash da linha, vínculo com o arquivo de origem e restrição `UNIQUE` na camada normalizada.

## 11. Inteligência artificial

### 11.1 O modelo pode

Interpretar a pergunta; identificar período, órgão ou fornecedor; escolher a métrica; sugerir agrupamento; expandir termos; redigir a explicação final; explicar limitações.

### 11.2 O código é responsável por

Validar a saída estruturada; limitar métricas e campos; executar a consulta; calcular valores; tratar `Decimal`; identificar duplicidades; validar fontes; montar tabelas e gráficos; verificar citações e registros.

### 11.3 Consulta estruturada

Definida em Zod (`StructuredQuerySchema`) no pacote `@fiscaliza-bh/shared`. O JSON Schema gerado é usado (1) como restrição de decodificação no LLM e (2) como validação no backend NestJS.

```json
{
  "period_start": "2025-01-01",
  "period_end": "2025-12-31",
  "terms": ["natal", "decoração natalina", "iluminação natalina"],
  "agency": null,
  "supplier": null,
  "metric": "paid_amount",
  "group_by": null,
  "order_by": "amount_desc",
  "limit": 100
}
```

A aplicação rejeita: métricas desconhecidas, campos não permitidos, períodos fora dos exercícios carregados na base (anteriores a 2022 ou futuros inexistentes), instruções SQL, comandos de alteração de dados e filtros fora do escopo. **O modelo nunca gera SQL executável.**

### 11.4 Funcionamento sem IA

Filtros, pesquisa textual, totais, agrupamentos, gráficos, exportação e visualização de registros funcionam sem o modelo. A IA é uma camada de interpretação e explicação.

### 11.5 Modelo local

- Camada `LlmClient` abstrata (API compatível com OpenAI) permite trocar o modelo sem alterar regras de negócio.
- Execução padrão: nativa no host (aproveita GPU AMD/NVIDIA/Apple); o container acessa via `host.docker.internal`.
- Perfil `ai-cpu` no Compose para quem não tem GPU.
- Escolha final por benchmark registrado no README: memória, latência, taxa de JSON válido, qualidade em português, aderência ao escopo.

## 12. Busca e relevância

| Etapa | Versão | Conteúdo                                                                                                                        |
| ----- | ------ | ------------------------------------------------------------------------------------------------------------------------------- |
| 1     | v1.0   | BM25, normalização de acentos/caixa (analyzer `brazilian` + `asciifolding`), expansão por dicionário e IA, filtros estruturados |
| 2     | v1.1   | Embeddings locais, busca híbrida, avaliação de precisão/recall                                                                  |
| 3     | v1.1+  | Classificação de candidatos por LLM com justificativa e revisão pelo usuário                                                    |

### 12.1 Relevância na v1.0 (determinística)

- **Alta**: termo principal presente no objeto da despesa e score acima do limiar superior → entra no total principal.
- **Média**: correspondência apenas por termo expandido ou score intermediário → subtotal separado, apresentado para revisão.
- **Baixa**: abaixo do limiar → fora do total, disponível em "registros descartados".

Limiares calibrados com o conjunto de avaliação e documentados. A interface sempre deixa claro se o total inclui ou não os registros de média relevância.

## 13. Interface

### 13.1 Tela principal

Dois caminhos: (1) filtros e busca direta; (2) chat em linguagem natural.

Elementos: resumo da base carregada; campo de pergunta; perguntas sugeridas; filtros visíveis; resposta principal; valor total; métrica; termos pesquisados; nível de confiança; gráficos; painel "Ver detalhes da análise" (com a consulta estruturada); tabela de registros; exportação CSV/PDF; links oficiais.

### 13.2 Gráficos

Obrigatórios: gastos por órgão, gastos por mês, comparação entre órgãos/exercícios.
Adicionais: maiores fornecedores, evolução acumulada, quantidade de pagamentos, distribuição por faixa de valor.

### 13.3 Princípios

Interface simples para o cidadão; detalhes técnicos em painel expansível; acessibilidade (contraste, navegação por teclado, rótulos); responsiva.

## 14. Auditoria e fontes

Cada resposta informa, quando aplicável: período, métrica, filtros, termos, registros encontrados / incluídos / ambíguos, total bruto, anulações/estornos, total líquido, **arquivo oficial de origem, linha de origem e link oficial do conjunto de dados**.

## 15. Exportação

- CSV dos registros (UTF-8 com BOM, separador `;`, compatível com Excel pt-BR).
- PDF com: pergunta, data da consulta, filtros, métrica, total, tabela resumida, registros, fontes e aviso metodológico.

## 16. Requisitos funcionais

| ID   | Requisito                                                                                     |
| ---- | --------------------------------------------------------------------------------------------- |
| RF01 | Importar o CSV oficial consolidado da PBH (2022 em diante), com opção de filtro por exercício |
| RF02 | Preservar origem: arquivo, URL, hash e metadados                                              |
| RF03 | Normalizar despesas sem perder o conteúdo original                                            |
| RF04 | Evitar duplicidade em reprocessamentos                                                        |
| RF05 | Consultar por período, órgão, fornecedor, objeto e faixa de valor                             |
| RF06 | Calcular totais, médias, máximos, mínimos e agrupamentos                                      |
| RF07 | Aceitar perguntas em português brasileiro                                                     |
| RF08 | Converter a pergunta em consulta estruturada validável                                        |
| RF09 | Exibir filtros e termos usados                                                                |
| RF10 | Exibir os registros que compõem o total                                                       |
| RF11 | Informar limitações de cobertura, ambiguidade e qualidade                                     |
| RF12 | Identificar perguntas fora do escopo e sugerir alternativas                                   |
| RF13 | Exportar CSV e PDF                                                                            |
| RF14 | Funcionar por filtros e busca direta sem o modelo                                             |

## 17. Requisitos não funcionais

| ID    | Requisito                                                                                                                                                                             |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RNF01 | Precisão financeira: `decimal.js` / `NUMERIC(19, 4)`, string no JSON, tolerância zero                                                                                                 |
| RNF02 | Reprodutibilidade: mesma consulta + mesma base = mesmo resultado                                                                                                                      |
| RNF03 | Rastreabilidade: todo valor associado aos registros que o compõem                                                                                                                     |
| RNF04 | Segurança: IA não executa SQL nem altera dados; API sem comandos genéricos                                                                                                            |
| RNF05 | Privacidade: dados conforme publicação oficial; **CPF mascarado na exibição tanto na coluna de documento quanto em menções no texto livre**; nenhum enriquecimento com dados pessoais |
| RNF06 | Execução local com Docker Compose e instruções documentadas                                                                                                                           |
| RNF07 | Portabilidade: Windows, Linux e macOS (incl. ARM)                                                                                                                                     |
| RNF08 | Testabilidade: importadores, normalizadores, cálculos, parser e relevância com testes                                                                                                 |
| RNF09 | Transparência: fonte, data de importação e metodologia visíveis                                                                                                                       |
| RNF10 | Desempenho: consultas determinísticas em < 1 s (p95) na base completa                                                                                                                 |

## 18. API

Interna ao frontend, documentada com OpenAPI (`/docs`).

```
GET  /health
GET  /api/metadata
GET  /api/sources
GET  /api/expenses
GET  /api/expenses/summary
GET  /api/expenses/by-month
GET  /api/expenses/by-agency
GET  /api/expenses/by-supplier
POST /api/query/interpret
POST /api/query/execute
GET  /api/query/{id}/evidence
GET  /api/export/csv
GET  /api/export/pdf
```

A API não expõe comandos genéricos de SQL ou Elasticsearch.

## 19. Testes e avaliação

### 19.1 Unitários

Conversão de valores brasileiros; datas; normalização e mascaramento de documento/texto; identificação de colunas; hash; deduplicação; somas; estornos/anulações; filtros; agrupamentos; validação e rejeição da consulta estruturada; regras de relevância.

### 19.2 Integração

Importação de CSV oficial (fixture); persistência no PostgreSQL via Drizzle; indexação e recuperação no Elasticsearch; consulta completa pela API NestJS; exportação CSV e PDF; execução sem o modelo. Serviços reais via containers no CI.

### 19.3 Conjunto de avaliação

50 perguntas em `backend/tests/evaluation/questions.jsonl`:

- **30 determinísticas** (filtros diretos, sem IA) — critério de aceite: 30/30 corretas.
- **20 em linguagem natural**, incluindo comparações entre anos e perguntas fora do escopo.

O valor esperado de cada pergunta é calculado por **caminho independente** (script lendo diretamente o CSV bruto), nunca pela mesma query da aplicação.

```json
{
  "id": "D001",
  "kind": "deterministic",
  "question": "Quanto foi pago ao fornecedor X em 2025?",
  "expected_filters": { "year": 2025, "supplier": "X", "metric": "paid_amount" },
  "expected_value": "0.00",
  "expected_records": [],
  "notes": "..."
}
```

### 19.4 Métricas publicadas no README

Precisão da interpretação; precisão dos filtros; citações válidas; registros recuperados; precisão e recall da relevância; tempo médio de consulta; respostas fora do escopo corretamente identificadas; taxa de JSON válido por modelo.

## 20. Privacidade, responsabilidade e fontes

Os dados são públicos e permanecem vinculados às fontes oficiais. A aplicação não sugere que uma despesa é irregular, ilícita ou corrupta. Aviso obrigatório na interface:

> O Fiscaliza BH é uma ferramenta de consulta e análise baseada em dados públicos. Os resultados dependem da qualidade, da atualização e da estrutura das fontes oficiais. A aplicação não substitui a consulta ao Portal da Transparência da Prefeitura de Belo Horizonte.

Também informa: data da coleta, arquivo de origem, período coberto, metodologia de busca, definição de valor pago, tratamento de anulações e negativos, limitações da relevância.

## 21. Roadmap e releases

| Fase                          | Release    | Entregas                                                                                                       |
| ----------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------- |
| 0 — Fundação e descoberta     | —          | Repositório, CI, Compose, download + manifesto SHA-256, perfilamento 2022–2026+, ADR 0006, dicionário de dados |
| A — Base de dados             | **v0.1.0** | Schema Drizzle, migrações, importador idempotente em streaming, testes do importador                           |
| B — Consultas determinísticas | **v0.2.0** | Filtros, agregações, endpoints NestJS, `decimal.js` ponta a ponta                                              |
| B' — Busca e interface        | **v0.3.0** | Elasticsearch, `SearchBackend`, frontend React com filtros e gráficos                                          |
| C — Linguagem natural         | **v0.4.0** | `StructuredQuery`, `LlmClient`, expansão de termos, fora de escopo                                             |
| D — Evidências e produto      | **v0.5.0** | Registros ambíguos, CSV/PDF, metodologia, aviso, CPF mascarado                                                 |
| E — Avaliação e entrega       | **v1.0.0** | 50 perguntas, métricas, benchmark de modelos, README final, vídeo                                              |

A partir da v0.3.0 o projeto já é demonstrável sem IA.

## 22. Critérios de aceite (v1.0.0)

- Base consolidada oficial (2022+) importada; todos os registros válidos disponíveis na camada normalizada.
- Importação idempotente.
- Cálculos com precisão decimal.
- Filtros e agregações funcionando.
- Elasticsearch integrado (ou alternativa documentada).
- Aplicação funcional sem IA.
- IA gerando consultas estruturadas válidas; fora de escopo identificado.
- Registros utilizados exibidos, com fonte oficial.
- CSV e PDF exportados.
- Testes unitários, de integração e e2e executando no CI.
- 30/30 perguntas determinísticas corretas; conjunto completo com 50 perguntas.
- Documentação técnica e ADRs atualizados.
- Vídeo mostrando consulta, filtros, registros e cálculo.

## 23. Estrutura do repositório

```
fiscaliza-bh/
├── packages/
│   └── shared/             # contratos Zod e tipos compartilhados (back + front)
├── backend/
│   ├── src/
│   │   ├── config/         # variáveis de ambiente validadas com Zod
│   │   ├── health/         # endpoint de saúde
│   │   ├── db/             # Drizzle ORM, schema e conexão
│   │   ├── ingestion/      # manifesto, leitor em streaming, normalização
│   │   ├── search/         # SearchBackend (Elasticsearch, PG FTS)
│   │   ├── ai/             # LlmClient, StructuredQuery, prompts
│   │   ├── calculations/   # métricas financeiras com decimal.js
│   │   └── exports/        # CSV, PDF
│   ├── drizzle/            # migrações SQL geradas pelo drizzle-kit
│   └── tests/
│       ├── unit/
│       ├── integration/
│       ├── evaluation/
│       └── fixtures/
├── frontend/               # React + TypeScript + Vite
├── data/
│   ├── raw/                # (ignorado) arquivos originais
│   ├── normalized/         # (ignorado)
│   └── manifests/          # versionado: URLs + SHA-256
├── docs/
│   ├── adr/
│   ├── data-dictionary.md
│   ├── methodology.md
│   └── specification.md
├── scripts/                # download-data.ts, profile-data.ts
├── .github/workflows/
├── docker-compose.yml
├── .env.example
├── package.json
├── README.md               # português
└── README.en.md            # inglês
```

## 24. Regra central

```
A IA interpreta.
O backend valida.
O banco calcula.
O Elasticsearch recupera.
A interface mostra as evidências.
```

Essa regra avalia decisões de arquitetura, prompts, endpoints e funcionalidades futuras.

## 25. Convenções do repositório

### 25.1 Idioma

| Item                                         | Idioma                                                    |
| -------------------------------------------- | --------------------------------------------------------- |
| Código, nomes de tabelas, colunas, endpoints | Inglês                                                    |
| Commits e descrições de PR                   | **Português**                                             |
| README                                       | Português (`README.md`) e inglês (`README.en.md`)         |
| Especificação, ADRs, metodologia             | Português                                                 |
| Termos de domínio sem tradução precisa       | Português em comentários/docstrings (empenho, liquidação) |

### 25.2 Commits

[Conventional Commits](https://www.conventionalcommits.org/) com tipo e escopo em inglês e descrição em português, no imperativo/presente:

```
<tipo>(<escopo>): <descrição>

tipos:   feat, fix, refactor, test, docs, chore, ci, build, perf, style
escopos: ingestion, domain, db, search, api, ai, calc, export, frontend, eval, infra, data, adr, shared
```

Exemplos:

```
feat(ingestion): adiciona conversão de valores monetários para Decimal
test(ingestion): cobre valores negativos e separadores de milhar
docs(adr): registra decisão de usar PostgreSQL e Drizzle ORM como fonte de verdade
```

Cada commit faz uma única coisa e mantém os testes passando.

### 25.3 Fluxo

- `main` protegida: alterações apenas via Pull Request com CI verde.
- Branches curtas: `feat/...`, `fix/...`, `docs/...`, `chore/...`.
- PRs com template (o quê / por quê / como testar / evidências), fechando issues (`Closes #N`), merge por squash.
- Milestones = fases do roadmap; labels por tipo e área; quadro no GitHub Projects.
- Releases SemVer com `CHANGELOG.md`.
