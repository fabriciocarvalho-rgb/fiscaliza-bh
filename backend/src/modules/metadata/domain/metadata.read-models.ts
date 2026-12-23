/**
 * @module modules/metadata/domain/metadata.read-models
 * Projeções (Read Models) imutáveis devolvidas pelas consultas de leitura da base importada.
 */

export interface SourceFileReadModel {
  readonly id: number;
  readonly fileName: string;
  readonly sourceUrl: string;
  readonly releaseUrl: string | null;
  readonly sha256: string;
  readonly sizeBytes: number;
  readonly rowCount: number;
  readonly importedRows: number;
  readonly skippedRows: number;
  readonly status: string;
  readonly errorMessage: string | null;
  readonly downloadedAt: string | null;
  readonly importedAt: string;
}

export interface YearPaymentTotalsReadModel {
  readonly fiscalYear: number;
  readonly paymentCount: number;
  readonly paidTotal: string;
  readonly settledTotal: string;
  readonly settledCancelledTotal: string;
  readonly committedCancelledTotal: string;
}

export interface YearCommitmentTotalsReadModel {
  readonly fiscalYear: number;
  readonly commitmentCount: number;
  readonly committedTotal: string;
}

export interface AgencyCatalogReadModel {
  readonly uoName: string;
  readonly uoNameNormalized: string;
  readonly uoCodes: string[];
}

export interface GlobalDateBoundsReadModel {
  readonly minPaymentDate: string | null;
  readonly maxPaymentDate: string | null;
  readonly totalCommitments: number;
}
