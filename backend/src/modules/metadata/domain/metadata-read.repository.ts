/**
 * @module modules/metadata/domain/metadata-read.repository
 * Porta de leitura (CQRS leve) que isola as consultas SQL de metadados das regras de aplicação.
 */

import type {
  AgencyCatalogReadModel,
  GlobalDateBoundsReadModel,
  SourceFileReadModel,
  YearCommitmentTotalsReadModel,
  YearPaymentTotalsReadModel,
} from './metadata.read-models';

export const METADATA_READ_REPOSITORY = Symbol('METADATA_READ_REPOSITORY');

export interface MetadataReadRepository {
  findAllSources(): Promise<SourceFileReadModel[]>;
  getYearPaymentTotals(): Promise<YearPaymentTotalsReadModel[]>;
  getYearCommitmentTotals(): Promise<YearCommitmentTotalsReadModel[]>;
  getGlobalDateBounds(): Promise<GlobalDateBoundsReadModel>;
  getAgencyCatalog(): Promise<AgencyCatalogReadModel[]>;
}
