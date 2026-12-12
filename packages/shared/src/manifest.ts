/**
 * @module manifest
 * Contratos de validação do manifesto oficial de dados da Prefeitura de Belo Horizonte (PBH).
 * Define os metadados de procedência e os hashes SHA-256 usados para garantir integridade local.
 */

import { z } from 'zod';

/**
 * Esquema Zod para cada arquivo listado no manifesto de dataset.
 *
 * Campos principais:
 * - `role`: papel do artefato (`primary_data` para a base tabular, `documentation` para o dicionário).
 * - `source_url`: URL canônica no portal de dados abertos (CKAN) da PBH.
 * - `release_url`: espelho imutável opcional (ex.: GitHub Releases), priorizado quando disponível.
 * - `is_dynamic_upstream`: indica se a origem é regenerada periodicamente pela PBH (exige `--update-manifest` quando o hash muda).
 * - `sha256`: resumo criptográfico esperado (64 caracteres hexadecimais em minúsculas).
 * - `row_count`: quantidade de linhas de dados no CSV (descontando o cabeçalho), quando aplicável.
 */
export const ManifestFileEntrySchema = z.object({
  id: z.string().min(1),
  role: z.enum(['primary_data', 'documentation']),
  file_name: z.string().min(1),
  format: z.enum(['CSV', 'PDF', 'XLSX']),
  encoding: z.string().nullable().default(null),
  delimiter: z.string().nullable().default(null),
  source_url: z.string().url(),
  release_url: z.string().url().nullable().default(null),
  is_dynamic_upstream: z.boolean().default(false),
  last_modified: z.string().nullable().default(null),
  size_bytes: z.number().int().nonnegative(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  row_count: z.number().int().nonnegative().nullable().default(null),
});

/**
 * Esquema Zod do manifesto completo de um conjunto de dados oficial (`data/manifests/*.json`).
 * Agrupa identificação do dataset, data do snapshot (`YYYY-MM-DD`), exercícios cobertos e arquivos.
 */
export const DatasetManifestSchema = z.object({
  dataset_id: z.string().min(1),
  title: z.string().min(1),
  publisher: z.string().min(1),
  portal_url: z.string().url(),
  snapshot_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  years_covered: z.array(z.number().int().min(2000)).min(1),
  files: z.array(ManifestFileEntrySchema).min(1),
});

/**
 * Metadados e parâmetros de verificação de um arquivo individual do manifesto.
 */
export type ManifestFileEntry = z.infer<typeof ManifestFileEntrySchema>;

/**
 * Estrutura completa e validada de um manifesto de dataset do Fiscaliza BH.
 */
export type DatasetManifest = z.infer<typeof DatasetManifestSchema>;
