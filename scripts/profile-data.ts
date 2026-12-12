/**
 * @module scripts/profile-data
 * CLI para executar o perfilamento estatístico e contábil sobre o CSV consolidado da PBH,
 * exibindo um resumo por exercício no console e opcionalmente exportando o relatório JSON completo.
 *
 * Flags suportadas:
 * - `--csv <caminho>`: aponta para um CSV alternativo (padrão: `data/raw/dados_abertos_despesas_a_partir_2022.csv`).
 * - `--output-json <caminho>`: grava o {@link ProfileReport} completo em arquivo JSON.
 */

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { profileCsv } from '../backend/src/ingestion/profiler';

const REPO_ROOT = path.resolve(__dirname, '..');
const DEFAULT_CSV = path.join(REPO_ROOT, 'data', 'raw', 'dados_abertos_despesas_a_partir_2022.csv');

/**
 * Parâmetros aceitos pela linha de comando do script de perfilamento.
 */
interface CliArgs {
  csvPath: string;
  outputJson: string | null;
}

/**
 * Interpreta os argumentos `--csv` e `--output-json` da linha de comando.
 *
 * @param argv Lista de argumentos recebida após o nome do script.
 * @returns Caminhos resolvidos de entrada e saída opcional.
 */
function parseArgs(argv: string[]): CliArgs {
  let csvPath = DEFAULT_CSV;
  let outputJson: string | null = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--csv' && argv[i + 1]) {
      csvPath = path.resolve(argv[i + 1] ?? DEFAULT_CSV);
      i += 1;
    } else if (arg === '--output-json' && argv[i + 1]) {
      outputJson = path.resolve(argv[i + 1] ?? '');
      i += 1;
    }
  }

  return { csvPath, outputJson };
}

/**
 * Formata uma string monetária já arredondada (`1234567.89`) com separadores de milhar.
 * Opera diretamente sobre texto, sem converter para `number`, preservando a precisão exata.
 *
 * @param decimalText Valor decimal em formato string produzido por `Decimal.toFixed(2)`.
 * @returns Representação formatada para leitura humana (ex.: `1,234,567.89`).
 */
function formatMoney(decimalText: string): string {
  const parts = decimalText.split('.');
  const integerPart = parts[0] ?? '0';
  const fractionPart = parts[1] ?? '00';
  const grouped = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${grouped}.${fractionPart}`;
}

/**
 * Ponto de entrada do CLI de perfilamento: valida a existência do CSV, executa `profileCsv`,
 * imprime o resumo por exercício e grava o JSON completo quando `--output-json` é informado.
 *
 * @returns Código de saída POSIX (`0` em sucesso, `1` se o CSV não existir).
 */
async function main(): Promise<number> {
  const { csvPath, outputJson } = parseArgs(process.argv.slice(2));

  try {
    const stat = await fs.stat(csvPath);
    if (!stat.isFile()) {
      console.error(`CSV not found: ${csvPath}. Run "npm run data:download" first.`);
      return 1;
    }
  } catch {
    console.error(`CSV not found: ${csvPath}. Run "npm run data:download" first.`);
    return 1;
  }

  const report = await profileCsv(csvPath);

  console.log(`File: ${report.file_name} (${report.size_bytes.toLocaleString('en-US')} bytes)`);
  console.log(
    `Total rows: ${report.total_rows.toLocaleString('en-US')} | Columns: ${report.column_count}`,
  );
  console.log(
    `Rows with CPF in free-text description: ${report.cpf_in_description_rows.toLocaleString('en-US')}`,
  );
  console.log('\nSummary by EXERCICIO:');

  for (const [year, info] of Object.entries(report.by_fiscal_year)) {
    const rowsStr = info.rows.toLocaleString('en-US').padStart(7);
    const empStr = info.unique_commitments.toLocaleString('en-US').padStart(6);
    const committedStr = formatMoney(info.dedup_committed_amount).padStart(17);
    const paidStr = formatMoney(info.paid_order_amount).padStart(17);
    console.log(
      `  ${year}: ${rowsStr} rows | empenhos=${empStr} | empenhado(dedup)=R$ ${committedStr} | pago(OP)=R$ ${paidStr}`,
    );
  }

  if (outputJson) {
    await fs.mkdir(path.dirname(outputJson), { recursive: true });
    await fs.writeFile(outputJson, `${JSON.stringify(report, null, 2)}\n`, 'utf-8');
    console.log(`\nSaved JSON profile to ${outputJson}`);
  }

  return 0;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
