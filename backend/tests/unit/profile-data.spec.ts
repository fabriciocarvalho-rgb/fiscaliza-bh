/**
 * @module tests/unit/profile-data
 * Suíte unitária do perfilador (`ingestion/profiler`): parsing monetário brasileiro e datas US,
 * deduplicação contábil de empenhos, tolerância a aspas não fechadas e detecção de CPF em texto livre.
 */

import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseBrDecimal, parseUsDateIso, profileCsv } from '../../src/ingestion/profiler';

/**
 * Cabeçalho real com as 63 colunas do arquivo consolidado de despesas da PBH.
 */
const HEADER = [
  '#EXERCICIO',
  'ANO_EMPENHO',
  'UO_EMPENHO',
  'NUMERO_EMPENHO',
  'DATA_EMPENHO',
  'VALOR_EMPENHO',
  'VALOR_EMPENHO_ANULADO',
  'INSTRUMENTO_JURIDICO',
  'ANO_LICITACAO',
  'MODALIDADE_LICITACAO',
  'NUMERO_LICITACAO',
  'CLASSIFICACAO',
  'JUSTIFICATIVA_SUCINTA',
  'ANO_LIQUIDACAO',
  'UO_LIQUIDACAO',
  'NUMERO_LIQUIDACAO',
  'DATA_LIQUIDACAO',
  'VALOR_LIQUIDACAO',
  'VALOR_LIQUIDACAO_ANULADO',
  'NOME_CREDOR',
  'NUMERO_DOCUMENTO',
  'ANO_ORDEM_PAGAMENTO',
  'NUMERO_ORDEM_PAGAMENTO',
  'DATA_ORDEM_PAGAMENTO',
  'VALOR_ORDEM_PAGAMENTO',
  'UO',
  'NOME_UO',
  'UA',
  'NOME_UA',
  'FUNCAO',
  'SUBFUNCAO',
  'NOME_SUBFUNCAO',
  'PROGRAMA',
  'NOME_PROGRAMA',
  'SUBPROGRAMA',
  'NOME_SUBPROGRAMA',
  'ACAO',
  'NOME_ACAO',
  'SUBACAO',
  'NOME_SUBACAO',
  'NATUREZA_DESPESA',
  'CATEGORIA_ECONOMICA',
  'NOME_CATEGORIA_ECONOMICA',
  'GRUPO_DESPESA',
  'NOME_GRUPO_DESPESA',
  'MODALIDADE_APLICACAO',
  'NOME_MODALIDADE_APLICACAO',
  'ELEMENTO_DESPESA',
  'NOME_ELEMENTO_DESPESA',
  'ITEM_DESPESA',
  'NOME_ITEM_DESPESA',
  'GRUPO_FONTE',
  'DESCRICAO_GRUPO_FONTE',
  'CODIGO_FONTE',
  'DESCRICAO_CODIGO_FONTE',
  'DETALHAMENTO_FONTE',
  'DESCRICAO_DETALHAMENTO_FONTE',
  'CODIGO_ORCAMENTARIO',
  'DESCRICAO_CODIGO_ORCAMENTARIO',
  'FONTE',
  'NOME_FONTE',
  'FONTE_SINTETICA',
  'NOME_FONTE_SINTETICA',
];

/**
 * Constrói uma linha CSV sintética com todas as 63 colunas oficiais, permitindo sobrescrever campos específicos.
 */
function makeRow(overrides: Record<string, string>): string {
  const cols: Record<string, string> = {};
  for (const col of HEADER) {
    cols[col.replace(/^#+/, '')] = 'X';
  }
  Object.assign(cols, {
    EXERCICIO: '2025',
    ANO_EMPENHO: '2025',
    UO_EMPENHO: '2500',
    NUMERO_EMPENHO: '430',
    DATA_EMPENHO: '03/15/2025 00:00:00',
    VALOR_EMPENHO: '1000,00',
    VALOR_EMPENHO_ANULADO: '0,00',
    JUSTIFICATIVA_SUCINTA: 'SERVICO DE LIMPEZA',
    ANO_LIQUIDACAO: '2025',
    UO_LIQUIDACAO: '2500',
    NUMERO_LIQUIDACAO: '10',
    DATA_LIQUIDACAO: '03/20/2025 00:00:00',
    VALOR_LIQUIDACAO: '400,00',
    VALOR_LIQUIDACAO_ANULADO: '0,00',
    NOME_CREDOR: 'FORNECEDOR A',
    NUMERO_DOCUMENTO: '12345678000199',
    ANO_ORDEM_PAGAMENTO: '2025',
    NUMERO_ORDEM_PAGAMENTO: '9001',
    DATA_ORDEM_PAGAMENTO: '03/25/2025 00:00:00',
    VALOR_ORDEM_PAGAMENTO: '400,00',
    UO: '2500',
    NOME_UO: 'SECRETARIA MUNICIPAL DE MEIO AMBIENTE',
    SUBPROGRAMA: '',
    NOME_SUBPROGRAMA: '',
  });
  Object.assign(cols, overrides);
  return HEADER.map((col) => cols[col.replace(/^#+/, '')] ?? '').join(';');
}

describe('ingestion/profiler', () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    for (const dir of tempDirs.splice(0)) {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('converte valores brasileiros com Decimal e datas US para ISO', () => {
    expect(parseBrDecimal('28909,87').toFixed(2)).toBe('28909.87');
    expect(parseBrDecimal('1.234,56').toFixed(2)).toBe('1234.56');
    expect(parseBrDecimal('').toFixed(2)).toBe('0.00');
    expect(parseUsDateIso('10/30/2025 00:00:00')).toBe('2025-10-30');
    expect(parseUsDateIso('invalido')).toBeNull();
  });

  it('deduplica valor empenhado, lida com aspa não fechada e detecta CPF no texto', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fiscaliza-prof-'));
    tempDirs.push(dir);

    const row1 = makeRow({
      NUMERO_LIQUIDACAO: '10',
      NUMERO_ORDEM_PAGAMENTO: '9001',
      VALOR_LIQUIDACAO: '400,00',
      VALOR_ORDEM_PAGAMENTO: '400,00',
      JUSTIFICATIVA_SUCINTA: '"Custeio com aspas nao fechadas na SUMOB',
    });
    const row2 = makeRow({
      NUMERO_LIQUIDACAO: '11',
      NUMERO_ORDEM_PAGAMENTO: '9002',
      VALOR_LIQUIDACAO: '600,00',
      VALOR_ORDEM_PAGAMENTO: '600,00',
      NUMERO_DOCUMENTO: '12345678901',
      JUSTIFICATIVA_SUCINTA: 'DEPOSITO JUDICIAL CPF: 123.456.789-01',
    });

    const csvPath = path.join(dir, 'fixture.csv');
    await fs.writeFile(csvPath, `\uFEFF${[HEADER.join(';'), row1, row2].join('\n')}\n`, 'utf-8');

    const report = await profileCsv(csvPath);
    const y2025 = report.by_fiscal_year['2025'];

    expect(report.total_rows).toBe(2);
    expect(report.column_count).toBe(63);
    expect(report.cpf_in_description_rows).toBe(1);
    expect(report.always_empty_columns).toEqual(['SUBPROGRAMA', 'NOME_SUBPROGRAMA']);
    expect(y2025?.unique_commitments).toBe(1);
    expect(y2025?.dedup_committed_amount).toBe('1000.00');
    expect(y2025?.raw_repeated_committed_amount).toBe('2000.00');
    expect(y2025?.paid_order_amount).toBe('1000.00');
  });
});
