import {
  type DatasetManifest,
  DatasetManifestSchema,
  type ManifestFileEntry,
} from '@fiscaliza-bh/shared';
import { createHash } from 'node:crypto';
import { createReadStream, promises as fs } from 'node:fs';
import path from 'node:path';

export const STREAM_CHUNK_SIZE = 262_144; // 256 KiB

export interface FileDigest {
  sha256: string;
  sizeBytes: number;
}

export interface FileVerificationResult {
  ok: boolean;
  message: string;
}

export async function loadManifest(manifestPath: string): Promise<DatasetManifest> {
  const raw = await fs.readFile(manifestPath, 'utf-8');
  const parsed: unknown = JSON.parse(raw);
  return DatasetManifestSchema.parse(parsed);
}

export async function saveManifest(manifest: DatasetManifest, manifestPath: string): Promise<void> {
  const validated = DatasetManifestSchema.parse(manifest);
  const content = `${JSON.stringify(validated, null, 2)}\n`;
  await fs.writeFile(manifestPath, content, 'utf-8');
}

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
  if (lastByte !== 0x0a) {
    lineCount += 1;
  }
  return Math.max(0, lineCount - 1);
}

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
