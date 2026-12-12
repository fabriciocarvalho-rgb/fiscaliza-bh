/**
 * @module ingestion/normalizer
 * Normalização contábil, conversão monetária exata, parsing de datas e mascaramento LGPD
 * para as linhas do CSV oficial de Despesas Consolidadas da PBH.
 */

import { createHash } from 'node:crypto';
import type { NewCommitmentRow, NewExpensePaymentRow } from '../db/schema';
import { parseBrDecimal } from './profiler';

const CPF_IN_TEXT_GLOBAL_RE = /\b(\d{3})\.(\d{3})\.(\d{3})-(\d{2})\b/g;

const REQUIRED_COLUMNS = [
  'EXERCICIO',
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
  'FONTE',
  'NOME_FONTE',
] as const;

export type SupplierType = 'PJ' | 'PF' | 'UNKNOWN';

export interface NormalizedDocument {
  digits: string | null;
  masked: string | null;
  supplierType: SupplierType;
}

export type PendingPaymentData = Omit<NewExpensePaymentRow, 'commitmentId' | 'sourceFileId'>;

export interface NormalizedCsvRow {
  commitmentKey: string;
  fiscalYear: number;
  commitment: NewCommitmentRow;
  payment: PendingPaymentData;
}

/**
 * Remove diacríticos (NFD), converte para minúsculas e colapsa espaços para facilitar filtros.
 */
export function normalizeText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Converte string monetária brasileira para representação decimal fixa de 4 casas (`NUMERIC(19,4)`).
 */
export function parseBrMoneyToDb(raw: string): string {
  return parseBrDecimal(raw).toFixed(4);
}

/**
 * Converte data no padrão americano `MM/DD/YYYY HH:MM:SS` (ou `MM/DD/YYYY`) para ISO `YYYY-MM-DD`.
 */
export function parseUsDateToIso(raw: string): string | null {
  const text = raw.trim();
  if (!text) {
    return null;
  }
  const match = /^(\d{2})\/(\d{2})\/(\d{4})(?:\s+\d{2}:\d{2}:\d{2})?$/.exec(text);
  if (!match) {
    throw new Error(`Data inválida encontrada no CSV: "${text}"`);
  }
  const month = Number(match[1]);
  const day = Number(match[2]);
  const year = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    throw new Error(`Data calendário inválida encontrada no CSV: "${text}"`);
  }
  return `${match[3]}-${match[1]}-${match[2]}`;
}

/**
 * Converte um ano opcional de 4 dígitos para inteiro ou `null` quando vazio.
 */
export function parseOptionalYear(raw: string): number | null {
  const text = raw.trim();
  if (!text) {
    return null;
  }
  if (!/^\d{4}$/.test(text)) {
    throw new Error(`Ano inválido encontrado no CSV: "${text}"`);
  }
  return Number(text);
}

/**
 * Mascara ocorrências de CPF formatado (`NNN.NNN.NNN-NN`) dentro de texto livre (RNF05).
 */
export function maskCpfInText(text: string): string {
  return text.replace(CPF_IN_TEXT_GLOBAL_RE, '***.$2.$3-**');
}

/**
 * Normaliza e classifica documento de credor (CNPJ, CPF mascarado ou registro atípico).
 */
export function normalizeSupplierDocument(raw: string): NormalizedDocument {
  const digits = raw.replace(/\D+/g, '');
  if (!digits) {
    return { digits: null, masked: null, supplierType: 'UNKNOWN' };
  }
  if (digits.length === 14) {
    const formatted = `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12, 14)}`;
    return { digits, masked: formatted, supplierType: 'PJ' };
  }
  if (digits.length === 11) {
    const masked = `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`;
    return { digits, masked, supplierType: 'PF' };
  }
  return { digits, masked: digits, supplierType: 'UNKNOWN' };
}

/**
 * Calcula hash SHA-256 determinístico da linha bruta para deduplicação idempotente.
 */
export function computeRowHash(rawLine: string): string {
  return createHash('sha256').update(rawLine, 'utf8').digest('hex');
}

/**
 * Mapeia os nomes das colunas do cabeçalho oficial (removendo BOM e `#`) e valida campos obrigatórios.
 */
export function buildColumnIndex(headerLine: string): Map<string, number> {
  const cleanHeader = headerLine.replace(/^\uFEFF/, '');
  const columns = cleanHeader.split(';').map((col) => col.replace(/^#+/, '').trim());
  const indexMap = new Map<string, number>();

  columns.forEach((col, pos) => {
    if (col) {
      indexMap.set(col, pos);
    }
  });

  for (const required of REQUIRED_COLUMNS) {
    if (!indexMap.has(required)) {
      throw new Error(`Coluna obrigatória ausente no cabeçalho do CSV: ${required}`);
    }
  }

  return indexMap;
}

function cell(row: string[], colIndex: Map<string, number>, columnName: string): string {
  const pos = colIndex.get(columnName);
  if (pos === undefined) {
    return '';
  }
  return (row[pos] ?? '').trim();
}

function optionalText(
  row: string[],
  colIndex: Map<string, number>,
  columnName: string,
): string | null {
  const value = cell(row, colIndex, columnName);
  return value.length > 0 ? value : null;
}

/**
 * Constrói a chave textual única do empenho utilizada como cache em memória no importador.
 */
export function makeCommitmentKey(year: number, uoCode: string, number: string): string {
  return `${year}|${uoCode}|${number}`;
}

/**
 * Converte uma linha bruta do CSV da PBH nos objetos normalizados de empenho e pagamento.
 */
export function normalizeCsvRow(
  rawLine: string,
  colIndex: Map<string, number>,
  sourceRowNumber: number,
): NormalizedCsvRow {
  // Divisão direta por ';' sem quoting CSV devido a 9 registros reais com aspas não fechadas.
  const row = rawLine.split(';');

  const fiscalYear = parseOptionalYear(cell(row, colIndex, 'EXERCICIO'));
  const commitmentYear = parseOptionalYear(cell(row, colIndex, 'ANO_EMPENHO'));
  if (fiscalYear === null || commitmentYear === null) {
    throw new Error(`Linha ${sourceRowNumber}: EXERCICIO ou ANO_EMPENHO ausente.`);
  }

  const commitmentUoCode = cell(row, colIndex, 'UO_EMPENHO');
  const commitmentNumber = cell(row, colIndex, 'NUMERO_EMPENHO');
  const uoCode = cell(row, colIndex, 'UO');
  const uoName = cell(row, colIndex, 'NOME_UO');
  const descriptionRaw = cell(row, colIndex, 'JUSTIFICATIVA_SUCINTA');
  const descriptionMasked = maskCpfInText(descriptionRaw);

  // Unifica colunas legadas de 2022 (FONTE/NOME_FONTE) com SIAFIC 2023+ (CODIGO_FONTE).
  const fundingSourceCode =
    optionalText(row, colIndex, 'CODIGO_FONTE') ?? optionalText(row, colIndex, 'FONTE');
  const fundingSourceName =
    optionalText(row, colIndex, 'DESCRICAO_CODIGO_FONTE') ??
    optionalText(row, colIndex, 'NOME_FONTE');

  const supplierName = optionalText(row, colIndex, 'NOME_CREDOR');
  const doc = normalizeSupplierDocument(cell(row, colIndex, 'NUMERO_DOCUMENTO'));

  const commitment: NewCommitmentRow = {
    commitmentYear,
    commitmentUoCode,
    commitmentNumber,
    commitmentDate: parseUsDateToIso(cell(row, colIndex, 'DATA_EMPENHO')),
    committedAmount: parseBrMoneyToDb(cell(row, colIndex, 'VALOR_EMPENHO')),
    legalInstrumentCode: optionalText(row, colIndex, 'INSTRUMENTO_JURIDICO'),
    biddingYear: parseOptionalYear(cell(row, colIndex, 'ANO_LICITACAO')),
    biddingModalityCode: optionalText(row, colIndex, 'MODALIDADE_LICITACAO'),
    biddingNumber: optionalText(row, colIndex, 'NUMERO_LICITACAO'),
    descriptionRaw,
    descriptionMasked,
    descriptionNormalized: normalizeText(descriptionMasked),
    budgetClassification: cell(row, colIndex, 'CLASSIFICACAO'),
    uoCode,
    uoName,
    uoNameNormalized: normalizeText(uoName),
    uaCode: cell(row, colIndex, 'UA'),
    uaName: cell(row, colIndex, 'NOME_UA'),
    functionCode: cell(row, colIndex, 'FUNCAO'),
    subfunctionCode: cell(row, colIndex, 'SUBFUNCAO'),
    subfunctionName: cell(row, colIndex, 'NOME_SUBFUNCAO'),
    programCode: cell(row, colIndex, 'PROGRAMA'),
    programName: cell(row, colIndex, 'NOME_PROGRAMA'),
    actionCode: cell(row, colIndex, 'ACAO'),
    actionName: cell(row, colIndex, 'NOME_ACAO'),
    subactionCode: cell(row, colIndex, 'SUBACAO'),
    subactionName: cell(row, colIndex, 'NOME_SUBACAO'),
    expenseNatureCode: cell(row, colIndex, 'NATUREZA_DESPESA'),
    economicCategoryCode: cell(row, colIndex, 'CATEGORIA_ECONOMICA'),
    economicCategoryName: cell(row, colIndex, 'NOME_CATEGORIA_ECONOMICA'),
    expenseGroupCode: cell(row, colIndex, 'GRUPO_DESPESA'),
    expenseGroupName: cell(row, colIndex, 'NOME_GRUPO_DESPESA'),
    applicationModalityCode: cell(row, colIndex, 'MODALIDADE_APLICACAO'),
    applicationModalityName: cell(row, colIndex, 'NOME_MODALIDADE_APLICACAO'),
    expenseElementCode: cell(row, colIndex, 'ELEMENTO_DESPESA'),
    expenseElementName: cell(row, colIndex, 'NOME_ELEMENTO_DESPESA'),
    expenseItemCode: cell(row, colIndex, 'ITEM_DESPESA'),
    expenseItemName: cell(row, colIndex, 'NOME_ITEM_DESPESA'),
    fundingSourceCode,
    fundingSourceName,
    siaficSourceGroupCode: optionalText(row, colIndex, 'GRUPO_FONTE'),
    siaficSourceGroupName: optionalText(row, colIndex, 'DESCRICAO_GRUPO_FONTE'),
  };

  const payment: PendingPaymentData = {
    rowHash: computeRowHash(rawLine),
    fiscalYear,
    committedCancelledAmount: parseBrMoneyToDb(cell(row, colIndex, 'VALOR_EMPENHO_ANULADO')),
    settlementYear: parseOptionalYear(cell(row, colIndex, 'ANO_LIQUIDACAO')),
    settlementUoCode: optionalText(row, colIndex, 'UO_LIQUIDACAO'),
    settlementNumber: optionalText(row, colIndex, 'NUMERO_LIQUIDACAO'),
    settlementDate: parseUsDateToIso(cell(row, colIndex, 'DATA_LIQUIDACAO')),
    settledAmount: parseBrMoneyToDb(cell(row, colIndex, 'VALOR_LIQUIDACAO')),
    settledCancelledAmount: parseBrMoneyToDb(cell(row, colIndex, 'VALOR_LIQUIDACAO_ANULADO')),
    paymentOrderYear: parseOptionalYear(cell(row, colIndex, 'ANO_ORDEM_PAGAMENTO')),
    paymentOrderNumber: optionalText(row, colIndex, 'NUMERO_ORDEM_PAGAMENTO'),
    paymentDate: parseUsDateToIso(cell(row, colIndex, 'DATA_ORDEM_PAGAMENTO')),
    paidAmount: parseBrMoneyToDb(cell(row, colIndex, 'VALOR_ORDEM_PAGAMENTO')),
    supplierName,
    supplierNameNormalized: supplierName ? normalizeText(supplierName) : null,
    supplierDocument: doc.digits,
    supplierDocumentMasked: doc.masked,
    supplierType: doc.supplierType,
    sourceRowNumber,
  };

  return {
    commitmentKey: makeCommitmentKey(commitmentYear, commitmentUoCode, commitmentNumber),
    fiscalYear,
    commitment,
    payment,
  };
}
