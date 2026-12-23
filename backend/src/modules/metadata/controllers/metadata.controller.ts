/**
 * @module modules/metadata/controllers/metadata.controller
 * Controlador HTTP fino responsável pelas rotas de metadados e rastreabilidade de fontes oficiais.
 */

import type { MetadataResponse, SourcesResponse } from '@fiscaliza-bh/shared';
import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MetadataService } from '../application/metadata.service';

@ApiTags('metadata')
@Controller('api')
export class MetadataController {
  constructor(private readonly metadataService: MetadataService) {}

  /**
   * Retorna resumo estrutural da base importada, exercícios disponíveis e lista de órgãos.
   */
  @Get('metadata')
  @ApiOperation({ summary: 'Retorna metadados da base carregada e totais por exercício' })
  @ApiOkResponse({ description: 'Resumo estrutural, exercícios e catálogo de UOs' })
  getMetadata(): Promise<MetadataResponse> {
    return this.metadataService.getMetadata();
  }

  /**
   * Lista os arquivos oficiais da PBH importados para o PostgreSQL com seus hashes SHA-256.
   */
  @Get('sources')
  @ApiOperation({ summary: 'Lista os arquivos oficiais de origem importados' })
  @ApiOkResponse({
    description: 'Lista de arquivos-fonte ordenados do mais recente ao mais antigo',
  })
  getSources(): Promise<SourcesResponse> {
    return this.metadataService.getSources();
  }
}
