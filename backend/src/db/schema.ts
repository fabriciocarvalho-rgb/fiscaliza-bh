/**
 * @module db/schema
 * Definição relacional das três tabelas principais no Drizzle ORM:
 * `source_files` (auditoria do arquivo oficial), `commitments` (empenhos únicos)
 * e `expense_payments` (liquidações, anulações e ordens de pagamento).
 */

import {
  bigint,
  bigserial,
  char,
  date,
  index,
  integer,
  numeric,
  pgTable,
  serial,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

/**
 * Registra cada snapshot oficial da PBH importado para o banco, garantindo
 * rastreabilidade por URL oficial, hash SHA-256 e contagem de linhas.
 */
export const sourceFiles = pgTable('source_files', {
  id: serial('id').primaryKey(),
  fileName: text('file_name').notNull(),
  sourceUrl: text('source_url').notNull(),
  releaseUrl: text('release_url'),
  sha256: char('sha256', { length: 64 }).notNull().unique(),
  sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
  rowCount: integer('row_count').notNull().default(0),
  importedRows: integer('imported_rows').notNull().default(0),
  skippedRows: integer('skipped_rows').notNull().default(0),
  status: text('status').notNull().default('importing'),
  errorMessage: text('error_message'),
  downloadedAt: timestamp('downloaded_at', { withTimezone: true }),
  importedAt: timestamp('imported_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Empenhos únicos identificados pela chave contábil natural
 * `(commitment_year, commitment_uo_code, commitment_number)`.
 * Armazená-los separadamente evita inflar `committed_amount` quando um empenho
 * possui múltiplas parcelas de liquidação/pagamento no CSV oficial.
 */
export const commitments = pgTable(
  'commitments',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    commitmentYear: smallint('commitment_year').notNull(),
    commitmentUoCode: text('commitment_uo_code').notNull(),
    commitmentNumber: text('commitment_number').notNull(),
    commitmentDate: date('commitment_date'),
    committedAmount: numeric('committed_amount', { precision: 19, scale: 4 }).notNull(),
    legalInstrumentCode: text('legal_instrument_code'),
    biddingYear: smallint('bidding_year'),
    biddingModalityCode: text('bidding_modality_code'),
    biddingNumber: text('bidding_number'),
    descriptionRaw: text('description_raw').notNull(),
    descriptionMasked: text('description_masked').notNull(),
    descriptionNormalized: text('description_normalized').notNull(),
    budgetClassification: text('budget_classification').notNull(),
    uoCode: text('uo_code').notNull(),
    uoName: text('uo_name').notNull(),
    uoNameNormalized: text('uo_name_normalized').notNull(),
    uaCode: text('ua_code').notNull(),
    uaName: text('ua_name').notNull(),
    functionCode: text('function_code').notNull(),
    subfunctionCode: text('subfunction_code').notNull(),
    subfunctionName: text('subfunction_name').notNull(),
    programCode: text('program_code').notNull(),
    programName: text('program_name').notNull(),
    actionCode: text('action_code').notNull(),
    actionName: text('action_name').notNull(),
    subactionCode: text('subaction_code').notNull(),
    subactionName: text('subaction_name').notNull(),
    expenseNatureCode: text('expense_nature_code').notNull(),
    economicCategoryCode: text('economic_category_code').notNull(),
    economicCategoryName: text('economic_category_name').notNull(),
    expenseGroupCode: text('expense_group_code').notNull(),
    expenseGroupName: text('expense_group_name').notNull(),
    applicationModalityCode: text('application_modality_code').notNull(),
    applicationModalityName: text('application_modality_name').notNull(),
    expenseElementCode: text('expense_element_code').notNull(),
    expenseElementName: text('expense_element_name').notNull(),
    expenseItemCode: text('expense_item_code').notNull(),
    expenseItemName: text('expense_item_name').notNull(),
    fundingSourceCode: text('funding_source_code'),
    fundingSourceName: text('funding_source_name'),
    siaficSourceGroupCode: text('siafic_source_group_code'),
    siaficSourceGroupName: text('siafic_source_group_name'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('commitments_natural_key_uidx').on(
      table.commitmentYear,
      table.commitmentUoCode,
      table.commitmentNumber,
    ),
    index('commitments_uo_norm_idx').on(table.uoNameNormalized),
    index('commitments_uo_code_idx').on(table.uoCode),
  ],
);

/**
 * Movimentações individuais de liquidação, anulação e ordem de pagamento
 * vinculadas a um empenho (`commitments`) e ao arquivo de origem (`source_files`).
 * O índice único em `row_hash` garante importação 100% idempotente.
 */
export const expensePayments = pgTable(
  'expense_payments',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    commitmentId: bigint('commitment_id', { mode: 'number' })
      .notNull()
      .references(() => commitments.id, { onDelete: 'restrict' }),
    sourceFileId: integer('source_file_id')
      .notNull()
      .references(() => sourceFiles.id, { onDelete: 'restrict' }),
    rowHash: char('row_hash', { length: 64 }).notNull().unique(),
    fiscalYear: smallint('fiscal_year').notNull(),
    committedCancelledAmount: numeric('committed_cancelled_amount', {
      precision: 19,
      scale: 4,
    }).notNull(),
    settlementYear: smallint('settlement_year'),
    settlementUoCode: text('settlement_uo_code'),
    settlementNumber: text('settlement_number'),
    settlementDate: date('settlement_date'),
    settledAmount: numeric('settled_amount', { precision: 19, scale: 4 }).notNull(),
    settledCancelledAmount: numeric('settled_cancelled_amount', {
      precision: 19,
      scale: 4,
    }).notNull(),
    paymentOrderYear: smallint('payment_order_year'),
    paymentOrderNumber: text('payment_order_number'),
    paymentDate: date('payment_date'),
    paidAmount: numeric('paid_amount', { precision: 19, scale: 4 }).notNull(),
    supplierName: text('supplier_name'),
    supplierNameNormalized: text('supplier_name_normalized'),
    supplierDocument: text('supplier_document'),
    supplierDocumentMasked: text('supplier_document_masked'),
    supplierType: text('supplier_type').notNull().default('UNKNOWN'),
    sourceRowNumber: integer('source_row_number').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('expense_payments_commitment_id_idx').on(table.commitmentId),
    index('expense_payments_fiscal_year_idx').on(table.fiscalYear),
    index('expense_payments_payment_date_idx').on(table.paymentDate),
    index('expense_payments_year_date_idx').on(table.fiscalYear, table.paymentDate),
    index('expense_payments_supplier_doc_idx').on(table.supplierDocument),
    index('expense_payments_supplier_name_norm_idx').on(table.supplierNameNormalized),
  ],
);

export type SourceFileRow = typeof sourceFiles.$inferSelect;
export type NewSourceFileRow = typeof sourceFiles.$inferInsert;
export type CommitmentRow = typeof commitments.$inferSelect;
export type NewCommitmentRow = typeof commitments.$inferInsert;
export type ExpensePaymentRow = typeof expensePayments.$inferSelect;
export type NewExpensePaymentRow = typeof expensePayments.$inferInsert;
