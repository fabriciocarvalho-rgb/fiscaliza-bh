# 0006 — Adoção da Despesa Consolidada do CKAN e ampliação multi-exercício (2022+)

- **Status:** Aceita
- **Data:** 2026-12-11

## Contexto

Na etapa inicial de descoberta dos dados (**Fase 0**), avaliamos duas fontes oficiais publicadas pela Prefeitura de Belo Horizonte para o exercício de 2025: as 12 planilhas mensais `.xlsx` da **Ordem Cronológica de Pagamentos** no portal institucional e o conjunto **`Despesa Consolidada, em Tempo Real`** (`despesa-consolidada-em-tempo-real`) no portal CKAN (`dados.pbh.gov.br`).

O diagnóstico empírico revelou duas limitações estruturais nas 12 planilhas `.xlsx` da Ordem Cronológica:

1. **Ausência de campos essenciais para o produto:** as planilhas de Ordem Cronológica não contêm a descrição/objeto da despesa (apenas a macrocategoria legal da Lei 14.133/2021, como _"I - fornecimento de bens"_, e justificativas de inversão de fila), nem os valores e números de empenho, liquidação ou anulação. Sem o texto do objeto, seria impossível responder perguntas temáticas em linguagem natural como _"quanto foi pago com decoração natalina?"_.
2. **Inconsistência severa de layout entre meses:**
   - de janeiro a agosto/2025 há 1 aba única (`Ordem cronológica`, 12 colunas), com erro de grafia em cabeçalho (`Fote Pagamento`) e artefatos de ponto flutuante binário no XML do Excel (`32323.200000000001`);
   - em setembro/2025 o arquivo passa a ter 43 abas (`Lista`, `Página1` e 41 abas por órgão com conjuntos parcialmente distintos de registros);
   - em outubro e novembro/2025 há 39 e 40 abas por órgão (14–15 colunas), incluindo duas abas em outubro onde o cabeçalho `DATA_PAGAMENTO` foi substituído manualmente por nomes próprios (`"luiz"` e `"REINALDO"`);
   - em dezembro/2025 há uma aba consolidada (`DADOS`, 7.357 linhas) ao lado de 41 abas por órgão (7.088 linhas), o que duplicaria os valores caso todas as abas fossem lidas sem curadoria específica.

Em contrapartida, o arquivo **`dados_abertos_despesas_a_partir_2022.csv`** do CKAN/SMFA, acompanhado do dicionário oficial **`dicionario-de-dados-despesas-v4.pdf`** (extraído do SIAFIC municipal):

- Contém `JUSTIFICATIVA_SUCINTA` (descrição detalhada do bem, serviço ou ação), classificação funcional-programática completa (`FUNCAO`, `SUBFUNCAO`, `PROGRAMA`, `ACAO`, `SUBACAO`, `ELEMENTO_DESPESA`, `ITEM_DESPESA`), 63 Unidades Orçamentárias da administração direta e indireta, credor (`NOME_CREDOR` e `NUMERO_DOCUMENTO`), licitação/instrumento jurídico e todas as fases financeiras (`VALOR_EMPENHO`, `VALOR_EMPENHO_ANULADO`, `VALOR_LIQUIDACAO`, `VALOR_LIQUIDACAO_ANULADO` e `VALOR_ORDEM_PAGAMENTO`).
- Segue um **único layout uniforme** para todos os exercícios publicados desde **2022** (mais de 707 mil registros cobrindo 2022–2026, atualizado diariamente pela PBH).

## Decisão

1. Adotar o conjunto oficial **`Despesa Consolidada, em Tempo Real`** (`dados_abertos_despesas_a_partir_2022.csv` + `dicionario-de-dados-despesas-v4.pdf`) como fonte primária e única da v1.0, descartando as 12 planilhas `.xlsx` da Ordem Cronológica.
2. **Ampliar o escopo temporal** para **todos os exercícios presentes no arquivo oficial (2022 em diante)**, permitindo filtros por exercício e comparações históricas entre anos, além de atualização futura com um único comando (`npm run data:download -- --update-manifest`).
3. Preservar reprodutibilidade determinística por meio do manifesto versionado `data/manifests/pbh-expenses.json` (com SHA-256, tamanho e contagem de linhas do snapshot) e suportar filtragem opcional por ano na importação para ambientes de desenvolvimento rápido.

## Alternativas consideradas

- **Usar apenas as 12 planilhas da Ordem Cronológica** — inviabilizaria busca textual por objeto da despesa, métricas de empenho/liquidação e avaliação de perguntas temáticas.
- **Ingestão híbrida das duas bases** — adicionaria complexidade de conciliação entre conceitos contábeis distintos (Ordem de Pagamento do SIAFIC vs. NPD da fila contratual da Lei 14.133) sem acrescentar colunas exigidas pelos requisitos funcionais do produto.

## Consequências

- ✅ Todos os requisitos funcionais (busca por objeto, filtros, métricas de empenho/liquidação/pagamento, anulações e rastreabilidade) passam a ser atendidos por uma única fonte oficial do SIAFIC.
- ✅ O sistema ganha análise histórica multi-exercício (2022–2026+) e atualização contínua trivial para anos futuros sem mudança de layout.
- ⚠️ Exige tratamento explícito da **granularidade do arquivo** nos cálculos com `decimal.js`: quando um empenho possui múltiplas liquidações/ordens de pagamento, `VALOR_EMPENHO` se repete nas linhas filhas e deve ser agregado por chave única de empenho `(ANO_EMPENHO, UO_EMPENHO, NUMERO_EMPENHO)`, enquanto `VALOR_ORDEM_PAGAMENTO` soma diretamente as parcelas.
- ⚠️ Exige parser sem quoting CSV (por haver 9 linhas com aspas não fechadas em `JUSTIFICATIVA_SUCINTA`), conversão de datas `MM/DD/YYYY HH:MM:SS` combinada com decimais brasileiros (`1234,56`) e mascaramento de CPFs tanto em `NUMERO_DOCUMENTO` quanto em menções no texto livre (`RNF05`).
