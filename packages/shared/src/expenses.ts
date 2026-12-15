/**
 * @module expenses
 * Contratos compartilhados em Zod para filtros multi-exercício, paginação clássica (`page`/`limit`),
 * metadados de carga oficial e respostas determinísticas da API Fiscaliza BH.
 */

import { z } from 'zod';

/**
 * Métricas contábeis suportadas pela API determinística.
 */
export const ExpenseMetricSchema = z.enum(['paid_amount', 'settled_amount', 'committed_amount']);
export type ExpenseMetric = z.infer<typeof ExpenseMetricSchema>;

/**
 * Opções de ordenação suportadas na listagem paginada de despesas.
 */
export const ExpenseOrderBySchema = z.enum([
  'date_desc',
  'date_asc',
  'amount_desc',
  'amount_asc',
  'id_desc',
]);
export type ExpenseOrderBy = z.infer<typeof ExpenseOrderBySchema>;

/**
 * Classificação do credor quanto ao tipo de documento identificado na base.
 */
export const SupplierTypeSchema = z.enum(['PJ', 'PF', 'UNKNOWN']);
export type SupplierType = z.infer<typeof SupplierTypeSchema>;

/**
 * Representação textual exata de valores decimais (até 4 casas decimais) para evitar perda IEEE 754.
 */
export const DecimalStringSchema = z.string().regex(/^-?\d+(?:\.\d{1,4})?$/);

/**
 * Data calendário no formato ISO `YYYY-MM-DD`.
 */
export const IsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/**
 * Parâmetros comuns de filtragem multi-exercício aceitos pelos endpoints de despesas.
 */
export const ExpenseFilterQuerySchema = z.object({
  year: z.coerce.number().int().min(2022).max(2100).optional(),
  years: z
    .string()
    .regex(/^\d{4}(?:,\d{4})*$/)
    .optional(),
  dateFrom: IsoDateSchema.optional(),
  dateTo: IsoDateSchema.optional(),
  agency: z.string().trim().min(1).max(200).optional(),
  supplier: z.string().trim().min(1).max(200).optional(),
  supplierType: SupplierTypeSchema.optional(),
  q: z.string().trim().min(1).max(200).optional(),
  fundingSource: z.string().trim().min(1).max(120).optional(),
  minAmount: DecimalStringSchema.optional(),
  maxAmount: DecimalStringSchema.optional(),
  metric: ExpenseMetricSchema.default('paid_amount'),
});
export type ExpenseFilterQuery = z.infer<typeof ExpenseFilterQuerySchema>;

/**
 * Parâmetros de listagem paginada (`GET /api/expenses`).
 */
export const ExpenseListQuerySchema = ExpenseFilterQuerySchema.extend({
  orderBy: ExpenseOrderBySchema.default('date_desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type ExpenseListQuery = z.infer<typeof ExpenseListQuerySchema>;

/**
 * Parâmetros de consultas de ranking (`GET /api/expenses/by-agency` e `by-supplier`).
 */
export const ExpenseRankingQuerySchema = ExpenseFilterQuerySchema.extend({
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type ExpenseRankingQuery = z.infer<typeof ExpenseRankingQuerySchema>;

/**
 * Metadados públicos de um arquivo oficial importado para o PostgreSQL.
 */
export const SourceFileDtoSchema = z.object({
  id: z.number().int(),
  fileName: z.string(),
  sourceUrl: z.string(),
  releaseUrl: z.string().nullable(),
  sha256: z.string(),
  sizeBytes: z.number().int(),
  rowCount: z.number().int(),
  importedRows: z.number().int(),
  skippedRows: z.number().int(),
  status: z.string(),
  errorMessage: z.string().nullable(),
  downloadedAt: z.string().nullable(),
  importedAt: z.string(),
});
export type SourceFileDto = z.infer<typeof SourceFileDtoSchema>;

/**
 * Resposta do endpoint `GET /api/sources`.
 */
export const SourcesResponseSchema = z.object({
  items: z.array(SourceFileDtoSchema),
});
export type SourcesResponse = z.infer<typeof SourcesResponseSchema>;

/**
 * Totais consolidados por exercício orçamentário.
 */
export const YearMetadataSchema = z.object({
  fiscalYear: z.number().int(),
  paymentCount: z.number().int(),
  commitmentCount: z.number().int(),
  paidTotal: DecimalStringSchema,
  settledTotal: DecimalStringSchema,
  settledCancelledTotal: DecimalStringSchema,
  committedTotal: DecimalStringSchema,
  committedCancelledTotal: DecimalStringSchema,
});
export type YearMetadata = z.infer<typeof YearMetadataSchema>;

/**
 * Órgão/Unidade Orçamentária disponível na base consolidada.
 */
export const AgencyOptionSchema = z.object({
  uoName: z.string(),
  uoNameNormalized: z.string(),
  uoCodes: z.array(z.string()),
});
export type AgencyOption = z.infer<typeof AgencyOptionSchema>;

/**
 * Resposta do endpoint `GET /api/metadata`.
 */
export const MetadataResponseSchema = z.object({
  availableYears: z.array(z.number().int()),
  minPaymentDate: IsoDateSchema.nullable(),
  maxPaymentDate: IsoDateSchema.nullable(),
  totalPayments: z.number().int(),
  totalCommitments: z.number().int(),
  totalsByYear: z.array(YearMetadataSchema),
  agencies: z.array(AgencyOptionSchema),
  latestImport: SourceFileDtoSchema.nullable(),
  methodologyNote: z.string(),
});
export type MetadataResponse = z.infer<typeof MetadataResponseSchema>;

/**
 * Espelho dos filtros efetivamente aplicados após normalização no domínio.
 */
export const AppliedFiltersSchema = z.object({
  years: z.array(z.number().int()),
  dateFrom: IsoDateSchema.nullable(),
  dateTo: IsoDateSchema.nullable(),
  agency: z.string().nullable(),
  supplier: z.string().nullable(),
  supplierType: SupplierTypeSchema.nullable(),
  q: z.string().nullable(),
  fundingSource: z.string().nullable(),
  minAmount: DecimalStringSchema.nullable(),
  maxAmount: DecimalStringSchema.nullable(),
  metric: ExpenseMetricSchema,
});
export type AppliedFilters = z.infer<typeof AppliedFiltersSchema>;

/**
 * Registro individual de despesa/pagamento retornado em `GET /api/expenses`,
 * com mascaramento LGPD aplicado (sem documento completo ou texto cru com CPF).
 */
export const ExpenseListItemSchema = z.object({
  id: z.number().int(),
  fiscalYear: z.number().int(),
  commitment: z.object({
    id: z.number().int(),
    year: z.number().int(),
    uoCode: z.string(),
    number: z.string(),
    date: IsoDateSchema.nullable(),
    committedAmount: DecimalStringSchema,
    descriptionMasked: z.string(),
    uoName: z.string(),
    uaCode: z.string(),
    uaName: z.string(),
    expenseElementCode: z.string(),
    expenseElementName: z.string(),
    fundingSourceCode: z.string().nullable(),
    fundingSourceName: z.string().nullable(),
  }),
  settlement: z.object({
    year: z.number().int().nullable(),
    number: z.string().nullable(),
    date: IsoDateSchema.nullable(),
    settledAmount: DecimalStringSchema,
    settledCancelledAmount: DecimalStringSchema,
  }),
  payment: z.object({
    orderYear: z.number().int().nullable(),
    orderNumber: z.string().nullable(),
    date: IsoDateSchema.nullable(),
    paidAmount: DecimalStringSchema,
    committedCancelledAmount: DecimalStringSchema,
  }),
  supplier: z.object({
    name: z.string().nullable(),
    documentMasked: z.string().nullable(),
    type: SupplierTypeSchema,
  }),
  source: z.object({
    fileId: z.number().int(),
    fileName: z.string(),
    sourceUrl: z.string(),
    rowNumber: z.number().int(),
  }),
});
export type ExpenseListItem = z.infer<typeof ExpenseListItemSchema>;

/**
 * Metadados de paginação clássica por página (`page` e `limit`).
 */
export const PageInfoSchema = z.object({
  page: z.number().int().min(1),
  limit: z.number().int().min(1),
  totalRecords: z.number().int().min(0),
  totalPages: z.number().int().min(0),
  hasNextPage: z.boolean(),
  hasPreviousPage: z.boolean(),
});
export type PageInfo = z.infer<typeof PageInfoSchema>;

/**
 * Totais agregados calculados sobre todo o recorte filtrado da listagem.
 */
export const ExpenseAggregateSummarySchema = z.object({
  totalRecords: z.number().int(),
  uniqueCommitments: z.number().int(),
  paidTotal: DecimalStringSchema,
  settledTotal: DecimalStringSchema,
  settledCancelledTotal: DecimalStringSchema,
  committedTotal: DecimalStringSchema,
  committedCancelledTotal: DecimalStringSchema,
});
export type ExpenseAggregateSummary = z.infer<typeof ExpenseAggregateSummarySchema>;

/**
 * Resposta completa do endpoint `GET /api/expenses`.
 */
export const ExpenseListResponseSchema = z.object({
  items: z.array(ExpenseListItemSchema),
  pageInfo: PageInfoSchema,
  summary: ExpenseAggregateSummarySchema,
  appliedFilters: AppliedFiltersSchema,
});
export type ExpenseListResponse = z.infer<typeof ExpenseListResponseSchema>;

/**
 * Resposta consolidada do endpoint `GET /api/expenses/summary`.
 */
export const ExpenseSummaryResponseSchema = z.object({
  metric: ExpenseMetricSchema,
  totalRecords: z.number().int(),
  paidRecordsCount: z.number().int(),
  uniqueCommitments: z.number().int(),
  grossPaidTotal: DecimalStringSchema,
  grossSettledTotal: DecimalStringSchema,
  settledCancelledTotal: DecimalStringSchema,
  netSettledTotal: DecimalStringSchema,
  grossCommittedTotal: DecimalStringSchema,
  committedCancelledTotal: DecimalStringSchema,
  netCommittedTotal: DecimalStringSchema,
  averagePaidAmount: DecimalStringSchema,
  minPaidAmount: DecimalStringSchema,
  maxPaidAmount: DecimalStringSchema,
  appliedFilters: AppliedFiltersSchema,
  sources: z.array(SourceFileDtoSchema),
});
export type ExpenseSummaryResponse = z.infer<typeof ExpenseSummaryResponseSchema>;

/**
 * Item da série temporal mensal retornada por `GET /api/expenses/by-month`.
 */
export const ExpenseByMonthItemSchema = z.object({
  year: z.number().int(),
  month: z.number().int().min(1).max(12),
  label: z.string(),
  recordCount: z.number().int(),
  paidTotal: DecimalStringSchema,
  settledTotal: DecimalStringSchema,
  cumulativePaidTotal: DecimalStringSchema,
  sharePercent: DecimalStringSchema,
});
export type ExpenseByMonthItem = z.infer<typeof ExpenseByMonthItemSchema>;

/**
 * Resposta do endpoint `GET /api/expenses/by-month`.
 */
export const ExpenseByMonthResponseSchema = z.object({
  metric: ExpenseMetricSchema,
  totalAmount: DecimalStringSchema,
  withoutDateCount: z.number().int(),
  withoutDateAmount: DecimalStringSchema,
  items: z.array(ExpenseByMonthItemSchema),
  appliedFilters: AppliedFiltersSchema,
});
export type ExpenseByMonthResponse = z.infer<typeof ExpenseByMonthResponseSchema>;

/**
 * Item do ranking por órgão (`GET /api/expenses/by-agency`).
 */
export const ExpenseByAgencyItemSchema = z.object({
  uoName: z.string(),
  uoNameNormalized: z.string(),
  uoCodes: z.array(z.string()),
  recordCount: z.number().int(),
  uniqueCommitments: z.number().int(),
  paidTotal: DecimalStringSchema,
  settledTotal: DecimalStringSchema,
  committedTotal: DecimalStringSchema,
  sharePercent: DecimalStringSchema,
});
export type ExpenseByAgencyItem = z.infer<typeof ExpenseByAgencyItemSchema>;

/**
 * Resposta do endpoint `GET /api/expenses/by-agency`.
 */
export const ExpenseByAgencyResponseSchema = z.object({
  metric: ExpenseMetricSchema,
  totalAmount: DecimalStringSchema,
  items: z.array(ExpenseByAgencyItemSchema),
  appliedFilters: AppliedFiltersSchema,
});
export type ExpenseByAgencyResponse = z.infer<typeof ExpenseByAgencyResponseSchema>;

/**
 * Item do ranking por credor/fornecedor (`GET /api/expenses/by-supplier`).
 */
export const ExpenseBySupplierItemSchema = z.object({
  supplierName: z.string().nullable(),
  supplierDocumentMasked: z.string().nullable(),
  supplierType: SupplierTypeSchema,
  recordCount: z.number().int(),
  uniqueCommitments: z.number().int(),
  paidTotal: DecimalStringSchema,
  settledTotal: DecimalStringSchema,
  sharePercent: DecimalStringSchema,
});
export type ExpenseBySupplierItem = z.infer<typeof ExpenseBySupplierItemSchema>;

/**
 * Resposta do endpoint `GET /api/expenses/by-supplier`.
 */
export const ExpenseBySupplierResponseSchema = z.object({
  metric: ExpenseMetricSchema,
  totalAmount: DecimalStringSchema,
  items: z.array(ExpenseBySupplierItemSchema),
  appliedFilters: AppliedFiltersSchema,
});
export type ExpenseBySupplierResponse = z.infer<typeof ExpenseBySupplierResponseSchema>;
