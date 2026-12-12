/**
 * @module scripts/download-data
 * CLI para download em streaming e verificação de integridade SHA-256 dos arquivos listados
 * no manifesto oficial da PBH (`data/manifests/pbh-expenses.json`).
 *
 * Flags suportadas:
 * - `--verify-only`: apenas valida os arquivos já existentes em disco contra o manifesto.
 * - `--from-origin`: força o uso da URL oficial (`source_url`) ignorando `release_url`.
 * - `--force`: refaz o download mesmo quando o arquivo local já está íntegro.
 * - `--update-manifest`: atualiza hash, tamanho, `last_modified` e `row_count` em fontes dinâmicas.
 * - `--manifest <caminho>`: especifica um arquivo de manifesto alternativo.
 * - `--raw-dir <diretorio>`: especifica o diretório de destino dos arquivos brutos.
 */

import { type ManifestFileEntry } from '@fiscaliza-bh/shared';
import { createHash } from 'node:crypto';
import { createWriteStream, promises as fs } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { type ReadableStream as WebReadableStream } from 'node:stream/web';
import {
  countCsvDataRows,
  loadManifest,
  saveManifest,
  verifyLocalFile,
} from '../backend/src/ingestion/manifest';

const REPO_ROOT = path.resolve(__dirname, '..');
const DEFAULT_MANIFEST = path.join(REPO_ROOT, 'data', 'manifests', 'pbh-expenses.json');
const DEFAULT_RAW_DIR = path.join(REPO_ROOT, 'data', 'raw');
const PROGRESS_STEP_BYTES = 50 * 1024 * 1024; // 50 MiB
const USER_AGENT =
  'FiscalizaBH-Downloader/0.1 (+https://github.com/fabriciocarvalho-rgb/fiscaliza-bh)';

/**
 * Opções normalizadas a partir dos argumentos de linha de comando.
 */
interface CliOptions {
  manifestPath: string;
  rawDir: string;
  verifyOnly: boolean;
  fromOrigin: boolean;
  force: boolean;
  updateManifest: boolean;
}

/**
 * Interpreta os argumentos recebidos via `process.argv` aplicando os valores padrão do repositório.
 *
 * @param argv Lista de argumentos após o caminho do script.
 * @returns Estrutura com as opções resolvidas para execução.
 */
function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    manifestPath: DEFAULT_MANIFEST,
    rawDir: DEFAULT_RAW_DIR,
    verifyOnly: false,
    fromOrigin: false,
    force: false,
    updateManifest: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--verify-only') {
      options.verifyOnly = true;
    } else if (arg === '--from-origin') {
      options.fromOrigin = true;
    } else if (arg === '--force') {
      options.force = true;
    } else if (arg === '--update-manifest') {
      options.updateManifest = true;
    } else if (arg === '--manifest' && argv[i + 1]) {
      options.manifestPath = path.resolve(argv[i + 1] ?? DEFAULT_MANIFEST);
      i += 1;
    } else if (arg === '--raw-dir' && argv[i + 1]) {
      options.rawDir = path.resolve(argv[i + 1] ?? DEFAULT_RAW_DIR);
      i += 1;
    }
  }

  return options;
}

/**
 * Seleciona a URL de download priorizando o espelho imutável (`release_url`), salvo quando
 * solicitado acesso direto à origem oficial (`preferOrigin = true`).
 *
 * @param entry Entrada do arquivo no manifesto.
 * @param preferOrigin Quando `true`, ignora `release_url` e usa `source_url`.
 * @returns URL escolhida para o download.
 */
function resolveDownloadUrl(entry: ManifestFileEntry, preferOrigin: boolean): string {
  if (!preferOrigin && entry.release_url) {
    return entry.release_url;
  }
  return entry.source_url;
}

/**
 * Baixa um arquivo via HTTP em streaming gravando em arquivo temporário `.part` e calculando
 * o SHA-256 simultaneamente, promovendo para o destino final apenas após conclusão integral.
 *
 * @param url Endereço remoto do arquivo.
 * @param destination Caminho final onde o arquivo deve ser salvo.
 * @returns Hash SHA-256 calculado, tamanho em bytes e cabeçalho `last-modified` (se presente).
 */
async function streamDownload(
  url: string,
  destination: string,
): Promise<{ sha256: string; sizeBytes: number; lastModified: string | null }> {
  await fs.mkdir(path.dirname(destination), { recursive: true });
  // Grava primeiro em `.part` para evitar arquivo final corrompido/parcial em caso de queda.
  const partPath = `${destination}.part`;

  const response = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT },
    redirect: 'follow',
  });
  if (!response.ok || !response.body) {
    throw new Error(`HTTP ${response.status} ao baixar ${url}`);
  }

  const contentLengthHeader = response.headers.get('content-length');
  const totalExpected =
    contentLengthHeader && /^\d+$/.test(contentLengthHeader) ? Number(contentLengthHeader) : null;
  const lastModified = response.headers.get('last-modified');

  const hash = createHash('sha256');
  let downloadedBytes = 0;
  let nextReport = PROGRESS_STEP_BYTES;

  const nodeStream = Readable.fromWeb(response.body as WebReadableStream<Uint8Array>);
  const outStream = createWriteStream(partPath);

  await new Promise<void>((resolve, reject) => {
    nodeStream.on('data', (rawChunk: Buffer | Uint8Array) => {
      const chunk = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk);
      // Atualiza o digest em streaming para não reler o arquivo inteiro após o download.
      hash.update(chunk);
      downloadedBytes += chunk.length;
      if (downloadedBytes >= nextReport) {
        if (totalExpected) {
          const pct = Math.round((downloadedBytes / totalExpected) * 100);
          console.log(
            `    ... ${(downloadedBytes / 1_048_576).toFixed(1)} / ${(totalExpected / 1_048_576).toFixed(1)} MiB (${pct}%)`,
          );
        } else {
          console.log(`    ... ${(downloadedBytes / 1_048_576).toFixed(1)} MiB`);
        }
        nextReport += PROGRESS_STEP_BYTES;
      }
    });

    outStream.on('finish', () => {
      resolve();
    });
    outStream.on('error', reject);
    nodeStream.on('error', reject);
    nodeStream.pipe(outStream);
  });

  // Renomeação atômica somente após o flush completo da stream em disco.
  await fs.rename(partPath, destination);

  return {
    sha256: hash.digest('hex'),
    sizeBytes: downloadedBytes,
    lastModified,
  };
}

/**
 * Ponto de entrada do CLI de download e verificação do manifesto de dados.
 *
 * @returns Código de saída POSIX (`0` em sucesso, `1` em falha de integridade ou ausência).
 */
async function main(): Promise<number> {
  const options = parseArgs(process.argv.slice(2));
  const manifest = await loadManifest(options.manifestPath);

  if (options.verifyOnly) {
    let allOk = true;
    for (const entry of manifest.files) {
      const result = await verifyLocalFile(entry, options.rawDir);
      console.log(`[${result.ok ? 'OK' : 'FAIL'}] ${entry.file_name}: ${result.message}`);
      allOk = allOk && result.ok;
    }
    return allOk ? 0 : 1;
  }

  let manifestUpdated = false;
  for (const entry of manifest.files) {
    const target = path.join(options.rawDir, entry.file_name);
    if (!options.force && !options.updateManifest) {
      const existing = await verifyLocalFile(entry, options.rawDir);
      if (existing.ok) {
        console.log(`[SKIP] ${entry.file_name} already verified: ${existing.message}`);
        continue;
      }
    }

    const url = resolveDownloadUrl(entry, options.fromOrigin || options.updateManifest);
    console.log(`[GET]  ${entry.file_name} <- ${url}`);
    const { sha256, sizeBytes, lastModified } = await streamDownload(url, target);

    if (sha256 !== entry.sha256) {
      // Só permite atualizar o manifesto quando `--update-manifest` está ativo e a fonte é dinâmica.
      if (options.updateManifest && entry.is_dynamic_upstream) {
        console.log(
          `[UPD]  Upstream snapshot changed for ${entry.file_name}: ${entry.sha256.slice(0, 12)}... -> ${sha256.slice(0, 12)}...`,
        );
        entry.sha256 = sha256;
        entry.size_bytes = sizeBytes;
        entry.last_modified = lastModified;
        if (entry.format === 'CSV') {
          entry.row_count = await countCsvDataRows(target);
        }
        manifest.snapshot_date = new Date().toISOString().slice(0, 10);
        manifestUpdated = true;
      } else {
        console.error(
          `[FAIL] SHA-256 mismatch for ${entry.file_name}!\n       Expected: ${entry.sha256}\n       Actual:   ${sha256}`,
        );
        if (entry.is_dynamic_upstream) {
          console.error(
            '       Note: PBH regenerates this CKAN file daily. Pass --update-manifest to adopt the new snapshot.',
          );
        }
        return 1;
      }
    } else {
      console.log(
        `[OK]   ${entry.file_name} (${sizeBytes.toLocaleString('en-US')} bytes, sha256=${sha256.slice(0, 16)}...)`,
      );
    }
  }

  if (manifestUpdated) {
    await saveManifest(manifest, options.manifestPath);
    console.log(`[SAVE] Updated manifest written to ${options.manifestPath}`);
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
