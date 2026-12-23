/**
 * @module modules/metadata/application/metadata.service
 * Serviço de aplicação que compõe metadados multi-exercício, proveniência de fontes
 * e nota metodológica oficial a partir dos Read Models devolvidos pelo repositório.
 */

import type { MetadataResponse, SourcesResponse, YearMetadata } from '@fiscaliza-bh/shared';
import { Inject, Injectable } from '@nestjs/common';
import {
  METADATA_READ_REPOSITORY,
  type MetadataReadRepository,
} from '../domain/metadata-read.repository';

const METHODOLOGY_NOTE =
  'Métrica padrão: valor pago (VALOR_ORDEM_PAGAMENTO). Valores empenhados (VALOR_EMPENHO) são deduplicados pela chave natural do empenho (ano, UO e número), evitando soma repetida em pagamentos parciais. CPFs são mascarados conforme a LGPD (RNF05).';

@Injectable()
export class MetadataService {
  constructor(
    @Inject(METADATA_READ_REPOSITORY)
    private readonly metadataRepository: MetadataReadRepository,
  ) {}

  /**
   * Lista todas as importações oficiais registradas em `source_files`.
   */
  async getSources(): Promise<SourcesResponse> {
    const items = await this.metadataRepository.findAllSources();
    return { items };
  }

  /**
   * Consolida cobertura de exercícios, datas extremas, órgãos disponíveis e nota metodológica.
   */
  async getMetadata(): Promise<MetadataResponse> {
    const [sources, yearPayments, yearCommitments, bounds, agencies] = await Promise.all([
      this.metadataRepository.findAllSources(),
      this.metadataRepository.getYearPaymentTotals(),
      this.metadataRepository.getYearCommitmentTotals(),
      this.metadataRepository.getGlobalDateBounds(),
      this.metadataRepository.getAgencyCatalog(),
    ]);

    const commitmentsByYear = new Map(
      yearCommitments.map((item) => [item.fiscalYear, item] as const),
    );

    const totalsByYear: YearMetadata[] = yearPayments.map((paymentYear) => {
      const commitmentYear = commitmentsByYear.get(paymentYear.fiscalYear);
      return {
        fiscalYear: paymentYear.fiscalYear,
        paymentCount: paymentYear.paymentCount,
        commitmentCount: commitmentYear?.commitmentCount ?? 0,
        paidTotal: paymentYear.paidTotal,
        settledTotal: paymentYear.settledTotal,
        settledCancelledTotal: paymentYear.settledCancelledTotal,
        committedTotal: commitmentYear?.committedTotal ?? '0.0000',
        committedCancelledTotal: paymentYear.committedCancelledTotal,
      };
    });

    const totalPayments = yearPayments.reduce((sum, item) => sum + item.paymentCount, 0);
    const latestImport = sources.find((item) => item.status === 'completed') ?? sources[0] ?? null;

    return {
      availableYears: totalsByYear.map((item) => item.fiscalYear),
      minPaymentDate: bounds.minPaymentDate,
      maxPaymentDate: bounds.maxPaymentDate,
      totalPayments,
      totalCommitments: bounds.totalCommitments,
      totalsByYear,
      agencies,
      latestImport,
      methodologyNote: METHODOLOGY_NOTE,
    };
  }
}
