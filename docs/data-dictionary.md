# Dicionário de Dados e Relatório de Perfilamento — Despesas PBH (2022–2026+)

Este documento registra a estrutura oficial e o diagnóstico empírico obtido na **Fase 0 — Descoberta dos Dados**, combinando o dicionário oficial da Secretaria Municipal de Fazenda (`dicionario-de-dados-despesas-v4.pdf`) com o perfilamento completo do arquivo `dados_abertos_despesas_a_partir_2022.csv` executado por [`scripts/profile-data.ts`](../scripts/profile-data.ts).

A motivação para adotar esta fonte no lugar das planilhas mensais da Ordem Cronológica está registrada no [ADR 0006](adr/0006-ckan-consolidated-expenses-multi-year.md).

---

## 1. Identificação da fonte

| Atributo                 | Valor                                                                                                     |
| ------------------------ | --------------------------------------------------------------------------------------------------------- |
| Conjunto no CKAN         | `despesa-consolidada-em-tempo-real` (_Despesa Consolidada, em Tempo Real_)                                |
| Publicador               | Secretaria Municipal de Fazenda (SMFA) — Prefeitura de Belo Horizonte                                     |
| Página oficial           | https://dados.pbh.gov.br/dataset/despesa-consolidada-em-tempo-real                                        |
| Manifesto versionado     | [`data/manifests/pbh-expenses.json`](../data/manifests/pbh-expenses.json)                                 |
| Arquivo de dados         | `dados_abertos_despesas_a_partir_2022.csv`                                                                |
| Dicionário oficial       | `dicionario-de-dados-despesas-v4.pdf`                                                                     |
| Codificação / formato    | `UTF-8 com BOM`, separador `;`, **sem encapsulamento por aspas**, cabeçalho iniciado por `#EXERCICIO;...` |
| Snapshot auditado        | `2026-12-11` (`666.827.329` bytes · `707.475` linhas de dados · `63` colunas)                             |
| Hash SHA-256 do snapshot | `a182f5e037f11475f7cb2a73225945badfebe70ebb371da28b3e954d2d2de37b`                                        |

---

## 2. Resumo quantitativo por exercício (2022–2026)

Valores calculados com precisão exata (`decimal.js`) sobre o snapshot de `2026-12-11`:

|  Exercício |      Linhas | Linhas c/ OP | Empenhos únicos | UOs distintas | Credores distintos | Empenhado deduplicado (R\$) | Empenhado anulado (R\$) |       Liquidado (R\$) | Pago — Ordens de Pagamento (R\$) |
| ---------: | ----------: | -----------: | --------------: | ------------: | -----------------: | --------------------------: | ----------------------: | --------------------: | -------------------------------: |
|   **2022** |     151.861 |      138.730 |          97.604 |            48 |             10.803 |           18.489.079.035,44 |        4.807.868.953,58 |     15.132.219.543,39 |                14.471.202.510,54 |
|   **2023** |     159.952 |      143.655 |         103.696 |            49 |             11.623 |           19.050.816.807,84 |        5.350.830.885,41 |     17.218.504.811,47 |                15.929.842.923,12 |
|   **2024** |     131.066 |      116.126 |          80.775 |            46 |             12.332 |           22.421.795.826,96 |        9.214.160.142,76 |     19.628.584.895,34 |                18.055.233.436,85 |
|   **2025** |     126.525 |      113.002 |          84.839 |            61 |             13.523 |           23.142.128.317,34 |        5.612.079.029,48 |     20.599.116.110,23 |                19.054.050.308,06 |
| **2026**\* |     138.071 |      119.198 |          90.424 |            57 |             15.180 |           24.501.431.902,84 |        4.166.246.094,22 |     21.009.319.119,35 |                20.101.671.511,67 |
|  **Total** | **707.475** |  **630.711** |     **457.338** |             — |                  — |      **107.605.251.890,42** |   **29.151.185.105,45** | **93.587.744.479,78** |            **87.612.000.690,24** |

_\* Exercício de 2026 com pagamentos registrados até `2026-12-10` na data do snapshot._

---

## 3. Achados críticos de engenharia de dados (regras obrigatórias de ingestão)

O perfilamento das `707.475` linhas revelou **seis características reais** que o pipeline de ingestão e a camada de cálculo **devem** respeitar:

### 3.1 Aspas duplas não fechadas e ausência de quoting CSV

- **0 de 707.475 linhas** divergem das `63` colunas quando divididas diretamente por `;`.
- Entretanto, `12.184` linhas contêm o caractere `"` no texto livre e **9 linhas iniciam `JUSTIFICATIVA_SUCINTA` com `"` sem fechá-la** (por digitação manual ou truncamento em 500 caracteres no sistema de origem, ex.: linhas `426.369` e `545.369`).
- **Regra:** todo leitor CSV do projeto deve dividir campos diretamente por `;` sem tratamento de aspas como delimitador (nunca um parser padrão com `quote='"'`, que engoliria milhares de registros adjacentes ou falharia por estouro de campo).

### 3.2 Granularidade mista e repetição de `VALOR_EMPENHO` nas parcelas

- O arquivo é desnormalizado na granularidade de **movimentação de execução (empenho → liquidação → ordem de pagamento)**.
- Quando um mesmo empenho `(ANO_EMPENHO, UO_EMPENHO, NUMERO_EMPENHO)` possui múltiplas liquidações ou ordens de pagamento parciais, a PBH **repete o `VALOR_EMPENHO` integral em todas as linhas filhas** (verificado em 100% dos empenhos multi-linha; em 2024, por exemplo, a soma bruta da coluna seria `R$ 121,08 bi` contra `R$ 22,42 bi` reais — inflação de 5,4×).
- Já `VALOR_ORDEM_PAGAMENTO` representa a parcela efetiva daquela linha (e vale `0,00` nas `76.764` linhas em que o empenho/liquidação ainda não gerou ordem de pagamento).
- **Regra:**
  - Métrica padrão **`paid_amount` (`VALOR_ORDEM_PAGAMENTO`)**: soma direta das linhas filtradas.
  - Métrica **`committed_amount` (`VALOR_EMPENHO`)**: agregação deduplicada pela chave natural do empenho `(commitment_year, commitment_uo_code, commitment_number)`.

### 3.3 Mistura de convenções regionais (datas americanas × decimais brasileiros)

- **Datas** (`DATA_EMPENHO`, `DATA_LIQUIDACAO`, `DATA_ORDEM_PAGAMENTO`): formato americano **`MM/DD/YYYY HH:MM:SS`** (ex.: `10/30/2025 00:00:00`). Interpretar como `DD/MM/YYYY` inverteria dia e mês nos dias `01` a `12`.
- **Valores monetários**: formato decimal brasileiro sem símbolo de moeda e sem separador de milhar, usando vírgula decimal com duas casas (ex.: `28909,87`, `0,00`). Não há valores negativos (`0` linhas < 0); estornos/cancelamentos aparecem como valores positivos nas colunas `VALOR_EMPENHO_ANULADO` e `VALOR_LIQUIDACAO_ANULADO`.

### 3.4 Transição contábil para o SIAFIC em 2023 (colunas de Fonte de Recursos)

- Em **2022** (`151.861` linhas), a origem do recurso está preenchida em `FONTE`, `NOME_FONTE`, `FONTE_SINTETICA` e `NOME_FONTE_SINTETICA`, enquanto as 8 colunas `GRUPO_FONTE .. DESCRICAO_CODIGO_ORCAMENTARIO` estão 100% vazias.
- A partir de **2023** (`555.614` linhas), com a adoção do SIAFIC (Decreto Federal nº 10.540/2020), ocorre o inverso: `FONTE .. NOME_FONTE_SINTETICA` ficam 100% vazias e os dados passam para `GRUPO_FONTE .. DESCRICAO_CODIGO_ORCAMENTARIO`.
- As colunas `SUBPROGRAMA` e `NOME_SUBPROGRAMA` estão **100% vazias** em todos os anos.
- **Regra:** na camada normalizada, expor `funding_source_code = COALESCE(CODIGO_FONTE, FONTE)` e `funding_source_name = COALESCE(DESCRICAO_CODIGO_FONTE, NOME_FONTE)` para consultas uniformes entre 2022 e 2026+, preservando os campos originais.

### 3.5 Reforma administrativa e variações de grafia em Unidades Orçamentárias

- Todos os órgãos da administração direta e entidades da administração indireta presentes no orçamento municipal (Fundo Municipal de Saúde, Educação, HOB, PRODABEL, SUDECAP, SLU, BHTRANS, BELOTUR, FMC, FPMZB, URBEL, BHPREV, SUMOB) **estão cobertos pela fonte** (~46 a 61 UOs ativas por ano).
- Ao longo de 2022–2026 ocorreram mudanças de código de UO (ex.: `FMAS` de `1011` para `3701`; `SUMOB` de `3501` para `3302`) e pequenas diferenças de acentuação (`SUPERINTENDENCIA` vs. `SUPERINTENDÊNCIA`).
- **Regra:** indexar e filtrar órgãos pelo nome normalizado (sem acentos e em caixa única), permitindo exibir também o código `UO` original de cada registro.

### 3.6 Privacidade e LGPD (`RNF05`) — CPFs na coluna de documento e no texto livre

- `NUMERO_DOCUMENTO` contém:
  - `588.652` registros com 14 dígitos (CNPJ — pessoa jurídica);
  - `85.381` registros com 11 dígitos (CPF — pessoa física);
  - `33.414` registros vazios (folha agregada, encargos gerais sem credor individualizado);
  - `28` registros com comprimentos atípicos (4, 7, 9 ou 10 dígitos — inscrições internas/zeros à esquerda suprimidos).
- Além disso, **`1.646` linhas contêm CPFs formatados (`NNN.NNN.NNN-NN`) dentro do próprio texto de `JUSTIFICATIVA_SUCINTA`** (comum em depósitos judiciais de medicamentos e indenizações).
- **Regra:** mascarar CPFs de 11 dígitos em `NUMERO_DOCUMENTO` (`***.456.789-**`) **e** aplicar mascaramento por expressão regular ao exibir/exportar `JUSTIFICATIVA_SUCINTA` na interface e nos relatórios CSV/PDF.

---

## 4. Catálogo completo das 63 colunas

|   # | Coluna original (CSV)           | Tipo na fonte       | Nulos (%) | Destino no modelo normalizado                    | Descrição                                                                       |
| --: | ------------------------------- | ------------------- | --------: | ------------------------------------------------ | ------------------------------------------------------------------------------- |
|   1 | `EXERCICIO`                     | Inteiro (`YYYY`)    |     0,00% | `fiscal_year`                                    | Ano do exercício da movimentação                                                |
|   2 | `ANO_EMPENHO`                   | Texto (`YYYY`)      |     0,00% | `commitment_year`                                | Ano de emissão do empenho                                                       |
|   3 | `UO_EMPENHO`                    | Texto               |     0,00% | `commitment_uo_code`                             | Código da UO emissora do empenho                                                |
|   4 | `NUMERO_EMPENHO`                | Inteiro/Texto       |     0,00% | `commitment_number`                              | Número da nota de empenho                                                       |
|   5 | `DATA_EMPENHO`                  | Data (`MM/DD/YYYY`) |     0,06% | `commitment_date`                                | Data de lançamento do empenho                                                   |
|   6 | `VALOR_EMPENHO`                 | Decimal (`0,00`)    |     0,00% | `committed_amount`                               | Valor do empenho (repete por parcela; ver §3.2)                                 |
|   7 | `VALOR_EMPENHO_ANULADO`         | Decimal (`0,00`)    |     0,00% | `committed_cancelled_amount`                     | Valor anulado do empenho                                                        |
|   8 | `INSTRUMENTO_JURIDICO`          | Texto               |    70,29% | `legal_instrument_code`                          | Código do contrato/instrumento jurídico                                         |
|   9 | `ANO_LICITACAO`                 | Texto               |    70,97% | `bidding_year`                                   | Ano da licitação                                                                |
|  10 | `MODALIDADE_LICITACAO`          | Texto               |     0,00% | `bidding_modality_code`                          | Código da modalidade licitatória                                                |
|  11 | `NUMERO_LICITACAO`              | Texto               |    70,97% | `bidding_number`                                 | Número do processo licitatório                                                  |
|  12 | `CLASSIFICACAO`                 | Texto               |     0,00% | `budget_classification`                          | Dotação funcional-programática completa                                         |
|  13 | `JUSTIFICATIVA_SUCINTA`         | Texto livre         |     0,00% | `description_raw` / `description_display`        | **Objeto da despesa**: descrição do bem, serviço ou ação                        |
|  14 | `ANO_LIQUIDACAO`                | Texto (`YYYY`)      |     5,38% | `settlement_year`                                | Ano da liquidação                                                               |
|  15 | `UO_LIQUIDACAO`                 | Texto               |     5,38% | `settlement_uo_code`                             | Código da UO responsável pela liquidação                                        |
|  16 | `NUMERO_LIQUIDACAO`             | Texto               |     5,38% | `settlement_number`                              | Número do documento de liquidação                                               |
|  17 | `DATA_LIQUIDACAO`               | Data (`MM/DD/YYYY`) |     5,38% | `settlement_date`                                | Data da liquidação                                                              |
|  18 | `VALOR_LIQUIDACAO`              | Decimal (`0,00`)    |     0,00% | `settled_amount`                                 | Valor liquidado                                                                 |
|  19 | `VALOR_LIQUIDACAO_ANULADO`      | Decimal (`0,00`)    |     0,00% | `settled_cancelled_amount`                       | Valor anulado da liquidação                                                     |
|  20 | `NOME_CREDOR`                   | Texto               |     4,70% | `supplier_name`                                  | Nome ou razão social do credor                                                  |
|  21 | `NUMERO_DOCUMENTO`              | Texto               |     4,72% | `supplier_document` / `supplier_document_masked` | CNPJ ou CPF do credor (sem pontuação na fonte)                                  |
|  22 | `ANO_ORDEM_PAGAMENTO`           | Texto (`YYYY`)      |    10,85% | `payment_order_year`                             | Ano de emissão da ordem de pagamento                                            |
|  23 | `NUMERO_ORDEM_PAGAMENTO`        | Texto               |    10,85% | `payment_order_number`                           | Número da ordem de pagamento                                                    |
|  24 | `DATA_ORDEM_PAGAMENTO`          | Data (`MM/DD/YYYY`) |    10,85% | `payment_date`                                   | Data de emissão da ordem de pagamento                                           |
|  25 | `VALOR_ORDEM_PAGAMENTO`         | Decimal (`0,00`)    |     0,00% | `paid_amount`                                    | **Métrica principal**: valor bruto da ordem de pagamento                        |
|  26 | `UO`                            | Texto               |     0,00% | `uo_code`                                        | Código da Unidade Orçamentária                                                  |
|  27 | `NOME_UO`                       | Texto               |     0,00% | `uo_name`                                        | Nome da Unidade Orçamentária (órgão/entidade)                                   |
|  28 | `UA`                            | Texto               |     0,00% | `ua_code`                                        | Código da Unidade Administrativa                                                |
|  29 | `NOME_UA`                       | Texto               |     0,00% | `ua_name`                                        | Nome da Unidade Administrativa                                                  |
|  30 | `FUNCAO`                        | Texto               |     0,00% | `function_code`                                  | Código da Função de governo                                                     |
|  31 | `SUBFUNCAO`                     | Texto               |     0,00% | `subfunction_code`                               | Código da Subfunção _(nota: `NOME_FUNCAO` consta no PDF mas não existe no CSV)_ |
|  32 | `NOME_SUBFUNCAO`                | Texto               |     0,00% | `subfunction_name`                               | Nome da Subfunção                                                               |
|  33 | `PROGRAMA`                      | Texto               |     0,00% | `program_code`                                   | Código do Programa governamental                                                |
|  34 | `NOME_PROGRAMA`                 | Texto               |     0,00% | `program_name`                                   | Nome do Programa                                                                |
|  35 | `SUBPROGRAMA`                   | Texto               |   100,00% | _(omitido — sempre nulo)_                        | Código do Subprograma (sem uso na base)                                         |
|  36 | `NOME_SUBPROGRAMA`              | Texto               |   100,00% | _(omitido — sempre nulo)_                        | Nome do Subprograma (sem uso na base)                                           |
|  37 | `ACAO`                          | Texto               |     0,00% | `action_code`                                    | Código do Projeto/Atividade                                                     |
|  38 | `NOME_ACAO`                     | Texto               |     0,00% | `action_name`                                    | Nome do Projeto/Atividade                                                       |
|  39 | `SUBACAO`                       | Texto               |     0,00% | `subaction_code`                                 | Código da Subação                                                               |
|  40 | `NOME_SUBACAO`                  | Texto               |     0,00% | `subaction_name`                                 | Nome da Subação                                                                 |
|  41 | `NATUREZA_DESPESA`              | Texto               |     0,00% | `expense_nature_code`                            | Código de 6 dígitos da natureza da despesa                                      |
|  42 | `CATEGORIA_ECONOMICA`           | Texto               |     0,00% | `economic_category_code`                         | Código da Categoria Econômica (3=Correntes, 4=Capital)                          |
|  43 | `NOME_CATEGORIA_ECONOMICA`      | Texto               |     0,00% | `economic_category_name`                         | Nome da Categoria Econômica                                                     |
|  44 | `GRUPO_DESPESA`                 | Texto               |     0,00% | `expense_group_code`                             | Código do Grupo de Natureza da Despesa                                          |
|  45 | `NOME_GRUPO_DESPESA`            | Texto               |     0,00% | `expense_group_name`                             | Nome do Grupo da Despesa                                                        |
|  46 | `MODALIDADE_APLICACAO`          | Texto               |     0,00% | `application_modality_code`                      | Código da Modalidade de Aplicação                                               |
|  47 | `NOME_MODALIDADE_APLICACAO`     | Texto               |     0,00% | `application_modality_name`                      | Nome da Modalidade de Aplicação                                                 |
|  48 | `ELEMENTO_DESPESA`              | Texto               |     0,00% | `expense_element_code`                           | Código do Elemento da Despesa                                                   |
|  49 | `NOME_ELEMENTO_DESPESA`         | Texto               |     0,00% | `expense_element_name`                           | Nome do Elemento da Despesa                                                     |
|  50 | `ITEM_DESPESA`                  | Texto               |     0,00% | `expense_item_code`                              | Código do Item da Despesa                                                       |
|  51 | `NOME_ITEM_DESPESA`             | Texto               |     0,00% | `expense_item_name`                              | Nome do Item da Despesa                                                         |
|  52 | `GRUPO_FONTE`                   | Texto               |    21,47% | `siafic_source_group_code`                       | Grupo da fonte no SIAFIC (preenchido a partir de 2023)                          |
|  53 | `DESCRICAO_GRUPO_FONTE`         | Texto               |    21,47% | `siafic_source_group_name`                       | Descrição do grupo da fonte no SIAFIC (2023+)                                   |
|  54 | `CODIGO_FONTE`                  | Texto               |    21,47% | `funding_source_code` (2023+)                    | Código da fonte no SIAFIC (2023+)                                               |
|  55 | `DESCRICAO_CODIGO_FONTE`        | Texto               |    21,47% | `funding_source_name` (2023+)                    | Descrição da fonte no SIAFIC (2023+)                                            |
|  56 | `DETALHAMENTO_FONTE`            | Texto               |    21,47% | `siafic_source_detail_code`                      | Código do detalhamento da fonte no SIAFIC (2023+)                               |
|  57 | `DESCRICAO_DETALHAMENTO_FONTE`  | Texto               |    21,47% | `siafic_source_detail_name`                      | Descrição do detalhamento da fonte no SIAFIC (2023+)                            |
|  58 | `CODIGO_ORCAMENTARIO`           | Texto               |    21,47% | `siafic_budget_code`                             | Código orçamentário no SIAFIC (2023+)                                           |
|  59 | `DESCRICAO_CODIGO_ORCAMENTARIO` | Texto               |    21,47% | `siafic_budget_name`                             | Descrição do código orçamentário no SIAFIC (2023+)                              |
|  60 | `FONTE`                         | Texto               |    78,53% | `funding_source_code` (2022)                     | Código legado da fonte de recursos (usado em 2022)                              |
|  61 | `NOME_FONTE`                    | Texto               |    78,53% | `funding_source_name` (2022)                     | Nome legado da fonte de recursos (usado em 2022)                                |
|  62 | `FONTE_SINTETICA`               | Texto               |    78,53% | `legacy_synthetic_source_code`                   | Código legado de desmembramento da fonte (2022)                                 |
|  63 | `NOME_FONTE_SINTETICA`          | Texto               |    78,53% | `legacy_synthetic_source_name`                   | Nome legado de desmembramento da fonte (2022)                                   |

> [!NOTE]
> Divergência documentada no dicionário oficial: o PDF `dicionario-de-dados-despesas-v4.pdf` lista `NOME_FUNCAO` entre `FUNCAO` e `SUBFUNCAO`, mas o arquivo CSV real publicado pela PBH **não possui a coluna `NOME_FUNCAO`** (possui `63` colunas em vez de `64`, iniciando o cabeçalho com `#EXERCICIO`).
