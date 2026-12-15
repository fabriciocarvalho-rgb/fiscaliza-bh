/**
 * @module common/http/zod-validation.pipe
 * Pipe NestJS enxuto usando apenas `zod` puro para validar query/body contra contratos
 * compartilhados de `@fiscaliza-bh/shared`, sem bibliotecas intermediárias.
 */

import { BadRequestException, type PipeTransform } from '@nestjs/common';
import type { ZodType, ZodTypeDef } from 'zod';

export class ZodValidationPipe<TOutput> implements PipeTransform<unknown, TOutput> {
  constructor(private readonly schema: ZodType<TOutput, ZodTypeDef, unknown>) {}

  transform(value: unknown): TOutput {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      const issues = result.error.issues.map((issue) => ({
        path: issue.path.join('.') || 'query',
        message: issue.message,
      }));

      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        message: 'Parâmetros de entrada inválidos.',
        issues,
      });
    }

    return result.data;
  }
}
