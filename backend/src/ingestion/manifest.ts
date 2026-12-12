/**
 * @module ingestion/manifest
 * Gerencia a leitura, persistência e verificação de integridade (SHA-256 e tamanho em bytes)
 * dos arquivos brutos definidos no manifesto oficial da PBH, utilizando leitura em streaming.
 */

import {
  type DatasetManifest,
  DatasetManifestSchema,
  type ManifestFileEntry,
} from '@fiscaliza-bh/shared';
import { createHash } from 'node:crypto';
import { createReadStream, promises as fs } from 'node:fs';
import path from 'node:path';

/**
 * Tamanho de bloco (256 KiB) adotado na leitura em streaming para processar arquivos
 * consolidados superiores a 600 MB com consumo de memória constante e baixo.
 */
export const STREAM_CHUNK_SIZE = 262_144; // 256 KiB

/**
 * Resultado da inspeção criptográfica de um arquivo em disco.
 */
export interface FileDigest {
  sha256: string;
  sizeBytes: number;
}

/**
 * Resultado da validação de integridade de uma entrada do manifesto no diretório local.
 */
export interface FileVerificationResult {
  ok: boolean;
  message: string;
}

/**
 * Carrega um arquivo de manifesto JSON e valida sua estrutura contra {@link DatasetManifestSchema}.
 *
 * @param manifestPath Caminho absoluto ou relativo do arquivo de manifesto.
 * @returns Manifesto validado e tipado.
 */
export async function loadManifest(manifestPath: string): Promise<DatasetManifest> {
  const raw = await fs.readFile(manifestPath, 'utf-8');
  const parsed: unknown = JSON.parse(raw);
  return DatasetManifestSchema.parse(parsed);
}

/**
 * Valida e grava o manifesto em disco com indentação de 2 espaços e quebra de linha final.
 *
 * @param manifest Objeto do manifesto a ser persistido.
 * @param manifestPath Caminho de destino do arquivo JSON.
 */
export async function saveManifest(manifest: DatasetManifest, manifestPath: string): Promise<void> {
  const validated = DatasetManifestSchema.parse(manifest);
  const content = `${JSON.stringify(validated, null, 2)}\n`;
  await fs.writeFile(manifestPath, content, 'utf-8');
}

/**
 * Calcula o hash SHA-256 e o tamanho total em bytes de um arquivo usando leitura em streaming.
 *
 * @param filePath Caminho do arquivo local a ser inspecionado.
 * @returns Hash hexadecimal em minúsculas e tamanho exato em bytes.
 */
export async function computeSha256(filePath: string): Promise<FileDigest> {
  const hash = createHash('sha256');
  let sizeBytes = 0;

  for await (const rawChunk of createReadStream(filePath, { highWaterMark: STREAM_CHUNK_SIZE })) {
    const chunk = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk);
    hash.update(chunk);
    sizeBytes += chunk.length;
  }

  return {
    sha256: hash.digest('hex'),
    sizeBytes,
  };
}

/**
 * Conta o número de registros (linhas de dados) de um CSV em streaming, descontando o cabeçalho.
 *
 * @param filePath Caminho do arquivo CSV local.
 * @returns Quantidade de linhas de dados (ou `0` caso o arquivo esteja vazio).
 */
export async function countCsvDataRows(filePath: string): Promise<number> {
  let lineCount = 0;
  let lastByte = 0x0a; // '\n'
  let hasBytes = false;

  for await (const rawChunk of createReadStream(filePath, { highWaterMark: STREAM_CHUNK_SIZE })) {
    const chunk = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk);
    if (chunk.length === 0) {
      continue;
    }
    hasBytes = true;
    // Varre diretamente o byte 0x0a ('\n') no Buffer para evitar decodificação UTF-8 e alocação de strings.
    let offset = 0;
    while ((offset = chunk.indexOf(0x0a, offset)) !== -1) {
      lineCount += 1;
      offset += 1;
    }
    lastByte = chunk[chunk.length - 1] ?? 0x0a;
  }

  if (!hasBytes) {
    return 0;
  }
  // Contabiliza a última linha quando o arquivo não termina com quebra de linha.
  if (lastByte !== 0x0a) {
    lineCount += 1;
  }
  // Subtrai 1 linha referente ao cabeçalho do CSV, garantindo piso zero.
  return Math.max(0, lineCount - 1);
}

/**
 * Verifica se um arquivo listado no manifesto existe localmente e confere com `sha256` e `size_bytes`.
 *
 * @param entry Entrada do manifesto referente ao arquivo esperado.
 * @param rawDir Diretório onde os arquivos brutos ficam armazenados.
 * @returns Objeto indicando sucesso (`ok`) e mensagem diagnóstica legível.
 */
export async function verifyLocalFile(
  entry: ManifestFileEntry,
  rawDir: string,
): Promise<FileVerificationResult> {
  const target = path.join(rawDir, entry.file_name);

  try {
    const stat = await fs.stat(target);
    if (!stat.isFile()) {
      return { ok: false, message: `missing: ${target}` };
    }
  } catch {
    return { ok: false, message: `missing: ${target}` };
  }

  const { sha256, sizeBytes } = await computeSha256(target);
  if (sha256 !== entry.sha256) {
    return {
      ok: false,
      message: `sha256 mismatch for ${entry.file_name}: expected ${entry.sha256}, got ${sha256}`,
    };
  }
  if (sizeBytes !== entry.size_bytes) {
    return {
      ok: false,
      message: `size mismatch for ${entry.file_name}: expected ${entry.size_bytes}, got ${sizeBytes}`,
    };
  }

  return {
    ok: true,
    message: `ok (${sizeBytes.toLocaleString('en-US')} bytes, sha256=${sha256.slice(0, 16)}...)`,
  };
}
