/**
 * @module tests/unit/manifest
 * Suíte unitária das rotinas de manifesto (`ingestion/manifest`): cálculo de SHA-256 em streaming,
 * detecção de ausência/adulteração, contagem de registros CSV e roundtrip do manifesto oficial.
 */

import type { ManifestFileEntry } from '@fiscaliza-bh/shared';
import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  computeSha256,
  countCsvDataRows,
  loadManifest,
  saveManifest,
  verifyLocalFile,
} from '../../src/ingestion/manifest';

/**
 * Gera uma entrada de manifesto sintética coerente com o conteúdo em memória informado.
 */
function sampleEntry(content: Buffer, fileName = 'sample.csv'): ManifestFileEntry {
  const sha256 = createHash('sha256').update(content).digest('hex');
  return {
    id: 'sample_csv',
    role: 'primary_data',
    file_name: fileName,
    format: 'CSV',
    encoding: 'utf-8-sig',
    delimiter: ';',
    source_url: 'https://dados.pbh.gov.br/sample.csv',
    release_url: null,
    is_dynamic_upstream: true,
    last_modified: null,
    size_bytes: content.length,
    sha256,
    row_count: 2,
  };
}

describe('ingestion/manifest', () => {
  const tempDirs: string[] = [];

  /**
   * Cria um diretório temporário isolado e o registra para limpeza automática no `afterEach`.
   */
  async function createTempDir(): Promise<string> {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fiscaliza-manifest-'));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(async () => {
    for (const dir of tempDirs.splice(0)) {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('calcula SHA-256 e valida arquivo local íntegro', async () => {
    const dir = await createTempDir();
    const payload = Buffer.from('#EXERCICIO;VALOR\n2025;100,00\n2026;250,50\n', 'utf-8');
    const filePath = path.join(dir, 'sample.csv');
    await fs.writeFile(filePath, payload);

    const entry = sampleEntry(payload);
    const digest = await computeSha256(filePath);
    const result = await verifyLocalFile(entry, dir);

    expect(digest.sha256).toBe(entry.sha256);
    expect(digest.sizeBytes).toBe(payload.length);
    expect(result.ok).toBe(true);
    expect(result.message).toContain('ok');
  });

  it('detecta arquivo ausente e arquivo adulterado', async () => {
    const dir = await createTempDir();
    const payload = Buffer.from('#EXERCICIO;VALOR\n2025;100,00\n', 'utf-8');
    const entry = sampleEntry(payload);

    const missing = await verifyLocalFile(entry, dir);
    expect(missing.ok).toBe(false);
    expect(missing.message).toContain('missing');

    await fs.writeFile(path.join(dir, 'sample.csv'), '#EXERCICIO;VALOR\n2025;999,00\n', 'utf-8');
    const tampered = await verifyLocalFile(entry, dir);
    expect(tampered.ok).toBe(false);
    expect(tampered.message).toContain('sha256 mismatch');
  });

  it('conta linhas de dados com e sem quebra de linha final', async () => {
    const dir = await createTempDir();
    const withNl = path.join(dir, 'with_nl.csv');
    const withoutNl = path.join(dir, 'without_nl.csv');

    await fs.writeFile(withNl, 'COL1;COL2\na;1\nb;2\nc;3\n', 'utf-8');
    await fs.writeFile(withoutNl, 'COL1;COL2\na;1\nb;2', 'utf-8');

    expect(await countCsvDataRows(withNl)).toBe(3);
    expect(await countCsvDataRows(withoutNl)).toBe(2);
  });

  it('valida o manifesto real do repositório e executa roundtrip', async () => {
    const dir = await createTempDir();
    const repoManifestPath = path.resolve(__dirname, '../../../data/manifests/pbh-expenses.json');
    const manifest = await loadManifest(repoManifestPath);

    expect(manifest.dataset_id).toBe('despesa-consolidada-em-tempo-real');
    expect(manifest.years_covered).toContain(2025);
    expect(manifest.files).toHaveLength(2);

    const copyPath = path.join(dir, 'copy.json');
    await saveManifest(manifest, copyPath);
    const reloaded = await loadManifest(copyPath);

    expect(reloaded).toEqual(manifest);
  });
});
