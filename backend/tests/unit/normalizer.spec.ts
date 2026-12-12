import { describe, expect, it } from 'vitest';
import {
  buildColumnIndex,
  computeRowHash,
  maskCpfInText,
  normalizeCsvRow,
  normalizeSupplierDocument,
  normalizeText,
  parseBrMoneyToDb,
  parseOptionalYear,
  parseUsDateToIso,
} from '../../src/ingestion/normalizer';

const HEADER_COLUMNS = [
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

function buildCsvLine(overrides: Record<string, string>): string {
  const row: Record<string, string> = {};
  for (const col of HEADER_COLUMNS) {
    row[col.replace(/^#+/, '')] = 'X';
  }
  Object.assign(row, {
    EXERCICIO: '2025',
    ANO_EMPENHO: '2025',
    UO_EMPENHO: '2302',
    NUMERO_EMPENHO: '9936',
    DATA_EMPENHO: '01/05/2025 00:00:00',
    VALOR_EMPENHO: '2138,43',
    VALOR_EMPENHO_ANULADO: '0,00',
    INSTRUMENTO_JURIDICO: '',
    ANO_LICITACAO: '',
    NUMERO_LICITACAO: '',
    JUSTIFICATIVA_SUCINTA: 'AQUISIÇÃO DE INSUMOS',
    ANO_LIQUIDACAO: '2025',
    UO_LIQUIDACAO: '2302',
    NUMERO_LIQUIDACAO: '13251',
    DATA_LIQUIDACAO: '12/01/2025 00:00:00',
    VALOR_LIQUIDACAO: '3,23',
    VALOR_LIQUIDACAO_ANULADO: '0,00',
    NOME_CREDOR: 'FORNECEDOR EXEMPLO LTDA',
    NUMERO_DOCUMENTO: '65313538000100',
    ANO_ORDEM_PAGAMENTO: '2025',
    NUMERO_ORDEM_PAGAMENTO: '101940',
    DATA_ORDEM_PAGAMENTO: '12/09/2025 00:00:00',
    VALOR_ORDEM_PAGAMENTO: '3,23',
    UO: '2302',
    NOME_UO: 'FUNDO MUNICIPAL DE SAÚDE',
    SUBPROGRAMA: '',
    NOME_SUBPROGRAMA: '',
    GRUPO_FONTE: '1',
    DESCRICAO_GRUPO_FONTE: 'RECURSOS DO EXERCÍCIO CORRENTE',
    CODIGO_FONTE: '500',
    DESCRICAO_CODIGO_FONTE: 'RECURSOS NÃO VINCULADOS DE IMPOSTOS',
    FONTE: '',
    NOME_FONTE: '',
  });
  Object.assign(row, overrides);
  return HEADER_COLUMNS.map((col) => row[col.replace(/^#+/, '')] ?? '').join(';');
}

describe('ingestion/normalizer', () => {
  it('converte valores monetários brasileiros com precisão de 4 casas decimais', () => {
    expect(parseBrMoneyToDb('28909,87')).toBe('28909.8700');
    expect(parseBrMoneyToDb('1.234.567,89')).toBe('1234567.8900');
    expect(parseBrMoneyToDb('')).toBe('0.0000');
  });

  it('interpreta datas americanas MM/DD/YYYY sem inverter dia e mês e rejeita inválidas', () => {
    expect(parseUsDateToIso('01/05/2025 00:00:00')).toBe('2025-01-05');
    expect(parseUsDateToIso('12/09/2025 00:00:00')).toBe('2025-12-09');
    expect(parseUsDateToIso('10/30/2025 00:00:00')).toBe('2025-10-30');
    expect(parseUsDateToIso('')).toBeNull();
    expect(() => parseUsDateToIso('13/30/2025 00:00:00')).toThrow();
    expect(() => parseUsDateToIso('30-10-2025')).toThrow();
  });

  it('valida anos opcionais', () => {
    expect(parseOptionalYear('2025')).toBe(2025);
    expect(parseOptionalYear('')).toBeNull();
    expect(() => parseOptionalYear('25')).toThrow();
  });

  it('normaliza e mascara documentos de fornecedores conforme LGPD', () => {
    expect(normalizeSupplierDocument('65313538000100')).toEqual({
      digits: '65313538000100',
      masked: '65.313.538/0001-00',
      supplierType: 'PJ',
    });
    expect(normalizeSupplierDocument('269.453.986-68')).toEqual({
      digits: '26945398668',
      masked: '***.453.986-**',
      supplierType: 'PF',
    });
    expect(normalizeSupplierDocument('')).toEqual({
      digits: null,
      masked: null,
      supplierType: 'UNKNOWN',
    });
    expect(normalizeSupplierDocument('123456789')).toEqual({
      digits: '123456789',
      masked: '123456789',
      supplierType: 'UNKNOWN',
    });
  });

  it('mascara múltiplos CPFs no texto livre preservando o texto bruto separado', () => {
    const raw = 'DEPÓSITO JUDICIAL PARA CPF: 269.453.986-68 E RESPONSÁVEL 111.222.333-44.';
    expect(maskCpfInText(raw)).toBe(
      'DEPÓSITO JUDICIAL PARA CPF: ***.453.986-** E RESPONSÁVEL ***.222.333-**.',
    );
  });

  it('normaliza acentuação de órgãos para unificar grafias distintas', () => {
    expect(normalizeText('SUPERINTENDÊNCIA DE MOBILIDADE')).toBe(
      normalizeText('SUPERINTENDENCIA   DE MOBILIDADE'),
    );
  });

  it('unifica fontes de recursos de 2022 (legado) e 2023+ (SIAFIC) e trata aspas não fechadas', () => {
    const colIndex = buildColumnIndex(`\uFEFF${HEADER_COLUMNS.join(';')}`);

    const line2022 = buildCsvLine({
      EXERCICIO: '2022',
      GRUPO_FONTE: '',
      DESCRICAO_GRUPO_FONTE: '',
      CODIGO_FONTE: '',
      DESCRICAO_CODIGO_FONTE: '',
      FONTE: '0',
      NOME_FONTE: 'RECURSOS ORDINÁRIOS DO TESOURO',
      JUSTIFICATIVA_SUCINTA: '"Custeio com aspas nao fechadas na SUMOB',
      NUMERO_DOCUMENTO: '12345678901',
    });

    const normalized2022 = normalizeCsvRow(line2022, colIndex, 2);
    expect(normalized2022.fiscalYear).toBe(2022);
    expect(normalized2022.commitment.fundingSourceCode).toBe('0');
    expect(normalized2022.commitment.fundingSourceName).toBe('RECURSOS ORDINÁRIOS DO TESOURO');
    expect(normalized2022.commitment.descriptionRaw).toBe(
      '"Custeio com aspas nao fechadas na SUMOB',
    );
    expect(normalized2022.payment.supplierType).toBe('PF');
    expect(normalized2022.payment.supplierDocumentMasked).toBe('***.456.789-**');
    expect(normalized2022.payment.sourceRowNumber).toBe(2);
    expect(normalized2022.payment.rowHash).toBe(computeRowHash(line2022));

    const line2025 = buildCsvLine({
      JUSTIFICATIVA_SUCINTA: 'PARA JOAO - CPF nº123.456.789-01',
    });
    const normalized2025 = normalizeCsvRow(line2025, colIndex, 3);
    expect(normalized2025.commitment.fundingSourceCode).toBe('500');
    expect(normalized2025.commitment.fundingSourceName).toBe('RECURSOS NÃO VINCULADOS DE IMPOSTOS');
    expect(normalized2025.commitment.descriptionMasked).toBe('PARA JOAO - CPF nº***.456.789-**');
    expect(normalized2025.commitment.descriptionNormalized).toBe(
      'para joao - cpf nº***.456.789-**',
    );
  });

  it('rejeita cabeçalho incompleto sem colunas obrigatórias', () => {
    expect(() => buildColumnIndex('#EXERCICIO;ANO_EMPENHO')).toThrow(/Coluna obrigatória ausente/);
  });
});
