/**
 * @module modules/metadata/metadata.module
 * Módulo NestJS que conecta o controlador HTTP e o serviço de aplicação ao repositório Drizzle.
 */

import { Module } from '@nestjs/common';
import { MetadataService } from './application/metadata.service';
import { MetadataController } from './controllers/metadata.controller';
import { METADATA_READ_REPOSITORY } from './domain/metadata-read.repository';
import { DrizzleMetadataReadRepository } from './infrastructure/drizzle-metadata-read.repository';

@Module({
  controllers: [MetadataController],
  providers: [
    MetadataService,
    {
      provide: METADATA_READ_REPOSITORY,
      useClass: DrizzleMetadataReadRepository,
    },
  ],
  exports: [MetadataService],
})
export class MetadataModule {}
