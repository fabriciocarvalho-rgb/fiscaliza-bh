import { z } from 'zod';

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

export const DatasetManifestSchema = z.object({
  dataset_id: z.string().min(1),
  title: z.string().min(1),
  publisher: z.string().min(1),
  portal_url: z.string().url(),
  snapshot_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  years_covered: z.array(z.number().int().min(2000)).min(1),
  files: z.array(ManifestFileEntrySchema).min(1),
});

export type ManifestFileEntry = z.infer<typeof ManifestFileEntrySchema>;
export type DatasetManifest = z.infer<typeof DatasetManifestSchema>;
