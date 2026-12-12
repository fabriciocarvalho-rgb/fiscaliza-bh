import Decimal from 'decimal.js';
import { createReadStream, promises as fs } from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const CPF_IN_TEXT_RE = /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/;

export interface FiscalYearSummary {
  rows: number;
  rows_with_payment_order: number;
  unique_commitments: number;
  unique_agencies: number;
  unique_suppliers: number;
  min_payment_date: string | null;
  max_payment_date: string | null;
  dedup_committed_amount: string;
  raw_repeated_committed_amount: string;
  committed_cancelled_amount: string;
  settled_amount: string;
  settled_cancelled_amount: string;
  paid_order_amount: string;
}

export interface ProfileReport {
  file_name: string;
  size_bytes: number;
  total_rows: number;
  column_count: number;
  columns: string[];
  negative_value_rows: number;
  cpf_in_description_rows: number;
  document_kinds: Record<string, number>;
  always_empty_columns: string[];
  partial_null_columns: Record<string, { null_rows: number; null_pct: number }>;
  by_fiscal_year: Record<string, FiscalYearSummary>;
  top_15_agencies_by_paid_amount: Array<{ agency: string; paid_order_amount: string }>;
}

interface YearAccumulator {
  rows: number;
  rowsWithPayment: number;
  rawCommitted: Decimal;
  committedByKey: Map<string, Decimal>;
  committedCancelled: Decimal;
  settled: Decimal;
  settledCancelled: Decimal;
  paidOrders: Decimal;
  agencies: Set<string>;
  suppliers: Set<string>;
  minPaymentDate: string | null;
  maxPaymentDate: string | null;
}

export function parseBrDecimal(raw: string): Decimal {
  const text = raw.trim();
  if (!text) {
    return new Decimal('0');
  }
  const normalized = text.includes(',') ? text.replaceAll('.', '').replace(',', '.') : text;
  return new Decimal(normalized);
}

export function parseUsDateIso(raw: string): string | null {
  const text = raw.trim();
  if (text.length < 10 || text[2] !== '/' || text[5] !== '/') {
    return null;
  }
  const month = text.slice(0, 2);
  const day = text.slice(3, 5);
  const year = text.slice(6, 10);
  if (!/^\d{2}$/.test(month) || !/^\d{2}$/.test(day) || !/^\d{4}$/.test(year)) {
    return null;
  }
  return `${year}-${month}-${day}`;
}

function getColumnIndex(indexMap: Map<string, number>, name: string): number {
  const pos = indexMap.get(name);
  if (pos === undefined) {
    throw new Error(`Coluna obrigatória ausente no CSV: ${name}`);
  }
  return pos;
}

function getOrCreateYear(map: Map<string, YearAccumulator>, yearKey: string): YearAccumulator {
  let acc = map.get(yearKey);
  if (!acc) {
    acc = {
      rows: 0,
      rowsWithPayment: 0,
      rawCommitted: new Decimal('0'),
      committedByKey: new Map(),
      committedCancelled: new Decimal('0'),
      settled: new Decimal('0'),
      settledCancelled: new Decimal('0'),
      paidOrders: new Decimal('0'),
      agencies: new Set(),
      suppliers: new Set(),
      minPaymentDate: null,
      maxPaymentDate: null,
    };
    map.set(yearKey, acc);
  }
  return acc;
}

export async function profileCsv(csvPath: string): Promise<ProfileReport> {
  const stat = await fs.stat(csvPath);
  const years = new Map<string, YearAccumulator>();
  const docKinds = new Map<string, number>();
  const agencyPaidTotals = new Map<string, Decimal>();

  let columns: string[] = [];
  let colCount = 0;
  let nullCounts: number[] = [];
  let totalRows = 0;
  let negativeValueRows = 0;
  let cpfInDescriptionRows = 0;

  let iEx = -1;
  let iAnoEmp = -1;
  let iUoEmp = -1;
  let iNumEmp = -1;
  let iVEmp = -1;
  let iVEmpA = -1;
  let iVLiq = -1;
  let iVLiqA = -1;
  let iNumOp = -1;
  let iDtOp = -1;
  let iVOp = -1;
  let iUo = -1;
  let iNomeUo = -1;
  let iDoc = -1;
  let iJust = -1;

  const stream = createReadStream(csvPath, { encoding: 'utf8', highWaterMark: 262_144 });
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });

  for await (const rawLine of rl) {
    if (columns.length === 0) {
      const cleanHeaderLine = rawLine.replace(/^\uFEFF/, '');
      columns = cleanHeaderLine.split(';').map((col) => col.replace(/^#+/, '').trim());
      colCount = columns.length;
      nullCounts = new Array<number>(colCount).fill(0);
      const indexMap = new Map<string, number>();
      columns.forEach((col, pos) => {
        indexMap.set(col, pos);
      });

      iEx = getColumnIndex(indexMap, 'EXERCICIO');
      iAnoEmp = getColumnIndex(indexMap, 'ANO_EMPENHO');
      iUoEmp = getColumnIndex(indexMap, 'UO_EMPENHO');
      iNumEmp = getColumnIndex(indexMap, 'NUMERO_EMPENHO');
      iVEmp = getColumnIndex(indexMap, 'VALOR_EMPENHO');
      iVEmpA = getColumnIndex(indexMap, 'VALOR_EMPENHO_ANULADO');
      iVLiq = getColumnIndex(indexMap, 'VALOR_LIQUIDACAO');
      iVLiqA = getColumnIndex(indexMap, 'VALOR_LIQUIDACAO_ANULADO');
      iNumOp = getColumnIndex(indexMap, 'NUMERO_ORDEM_PAGAMENTO');
      iDtOp = getColumnIndex(indexMap, 'DATA_ORDEM_PAGAMENTO');
      iVOp = getColumnIndex(indexMap, 'VALOR_ORDEM_PAGAMENTO');
      iUo = getColumnIndex(indexMap, 'UO');
      iNomeUo = getColumnIndex(indexMap, 'NOME_UO');
      iDoc = getColumnIndex(indexMap, 'NUMERO_DOCUMENTO');
      iJust = getColumnIndex(indexMap, 'JUSTIFICATIVA_SUCINTA');
      continue;
    }

    if (!rawLine.trim()) {
      continue;
    }

    // Divisão direta por ';' sem quoting CSV (QUOTE_NONE) devido a aspas não fechadas na fonte.
    const row = rawLine.split(';');
    totalRows += 1;

    for (let c = 0; c < colCount; c += 1) {
      const cell = row[c];
      if (!cell || cell.trim().length === 0) {
        nullCounts[c] = (nullCounts[c] ?? 0) + 1;
      }
    }

    const ex = (row[iEx] ?? '').trim();
    const acc = getOrCreateYear(years, ex);
    acc.rows += 1;

    const vEmp = parseBrDecimal(row[iVEmp] ?? '');
    const vEmpA = parseBrDecimal(row[iVEmpA] ?? '');
    const vLiq = parseBrDecimal(row[iVLiq] ?? '');
    const vLiqA = parseBrDecimal(row[iVLiqA] ?? '');
    const vOp = parseBrDecimal(row[iVOp] ?? '');

    if (
      vEmp.isNegative() ||
      vEmpA.isNegative() ||
      vLiq.isNegative() ||
      vLiqA.isNegative() ||
      vOp.isNegative()
    ) {
      negativeValueRows += 1;
    }

    acc.rawCommitted = acc.rawCommitted.plus(vEmp);
    const empKey = `${(row[iAnoEmp] ?? '').trim()}|${(row[iUoEmp] ?? '').trim()}|${(row[iNumEmp] ?? '').trim()}`;
    if (!acc.committedByKey.has(empKey)) {
      acc.committedByKey.set(empKey, vEmp);
    }
    acc.committedCancelled = acc.committedCancelled.plus(vEmpA);
    acc.settled = acc.settled.plus(vLiq);
    acc.settledCancelled = acc.settledCancelled.plus(vLiqA);
    acc.paidOrders = acc.paidOrders.plus(vOp);

    if ((row[iNumOp] ?? '').trim().length > 0) {
      acc.rowsWithPayment += 1;
      const isoDate = parseUsDateIso(row[iDtOp] ?? '');
      if (isoDate) {
        if (!acc.minPaymentDate || isoDate < acc.minPaymentDate) {
          acc.minPaymentDate = isoDate;
        }
        if (!acc.maxPaymentDate || isoDate > acc.maxPaymentDate) {
          acc.maxPaymentDate = isoDate;
        }
      }
    }

    const uoCode = (row[iUo] ?? '').trim();
    const uoLabel = `${uoCode} - ${(row[iNomeUo] ?? '').trim()}`;
    acc.agencies.add(uoCode);
    const prevAgencyTotal = agencyPaidTotals.get(uoLabel) ?? new Decimal('0');
    agencyPaidTotals.set(uoLabel, prevAgencyTotal.plus(vOp));

    const digits = (row[iDoc] ?? '').replace(/\D+/g, '');
    if (digits.length === 0) {
      docKinds.set('empty', (docKinds.get('empty') ?? 0) + 1);
    } else if (digits.length === 14) {
      docKinds.set('cnpj_14', (docKinds.get('cnpj_14') ?? 0) + 1);
      acc.suppliers.add(digits);
    } else if (digits.length === 11) {
      docKinds.set('cpf_11', (docKinds.get('cpf_11') ?? 0) + 1);
      acc.suppliers.add(digits);
    } else {
      const key = `other_len_${digits.length}`;
      docKinds.set(key, (docKinds.get(key) ?? 0) + 1);
      acc.suppliers.add(digits);
    }

    if (CPF_IN_TEXT_RE.test(row[iJust] ?? '')) {
      cpfInDescriptionRows += 1;
    }
  }

  const byFiscalYear: Record<string, FiscalYearSummary> = {};
  for (const yearKey of Array.from(years.keys()).sort()) {
    const acc = years.get(yearKey);
    if (!acc) continue;
    let dedupCommitted = new Decimal('0');
    for (const val of acc.committedByKey.values()) {
      dedupCommitted = dedupCommitted.plus(val);
    }
    byFiscalYear[yearKey] = {
      rows: acc.rows,
      rows_with_payment_order: acc.rowsWithPayment,
      unique_commitments: acc.committedByKey.size,
      unique_agencies: acc.agencies.size,
      unique_suppliers: acc.suppliers.size,
      min_payment_date: acc.minPaymentDate,
      max_payment_date: acc.maxPaymentDate,
      dedup_committed_amount: dedupCommitted.toFixed(2),
      raw_repeated_committed_amount: acc.rawCommitted.toFixed(2),
      committed_cancelled_amount: acc.committedCancelled.toFixed(2),
      settled_amount: acc.settled.toFixed(2),
      settled_cancelled_amount: acc.settledCancelled.toFixed(2),
      paid_order_amount: acc.paidOrders.toFixed(2),
    };
  }

  const alwaysEmptyColumns: string[] = [];
  const partialNullColumns: Record<string, { null_rows: number; null_pct: number }> = {};
  columns.forEach((col, pos) => {
    const nulls = nullCounts[pos] ?? 0;
    if (nulls === totalRows && totalRows > 0) {
      alwaysEmptyColumns.push(col);
    } else if (nulls > 0 && nulls < totalRows) {
      partialNullColumns[col] = {
        null_rows: nulls,
        null_pct: Number(((nulls / totalRows) * 100).toFixed(2)),
      };
    }
  });

  const top15Agencies = Array.from(agencyPaidTotals.entries())
    .sort(([, a], [, b]) => b.comparedTo(a))
    .slice(0, 15)
    .map(([agency, val]) => ({
      agency,
      paid_order_amount: val.toFixed(2),
    }));

  const documentKindsObj: Record<string, number> = {};
  for (const [key, count] of docKinds.entries()) {
    documentKindsObj[key] = count;
  }

  return {
    file_name: path.basename(csvPath),
    size_bytes: stat.size,
    total_rows: totalRows,
    column_count: colCount,
    columns,
    negative_value_rows: negativeValueRows,
    cpf_in_description_rows: cpfInDescriptionRows,
    document_kinds: documentKindsObj,
    always_empty_columns: alwaysEmptyColumns,
    partial_null_columns: partialNullColumns,
    by_fiscal_year: byFiscalYear,
    top_15_agencies_by_paid_amount: top15Agencies,
  };
}
