/**
 * @module common/http/domain-error.filter
 * Filtro global NestJS que traduz erros puros de domínio ({@link DomainValidationError})
 * em respostas HTTP `400 Bad Request`, preservando a camada `domain/` livre do NestJS.
 */

import { type ArgumentsHost, Catch, type ExceptionFilter, HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { DomainValidationError } from '../domain/domain-validation.error';

@Catch(DomainValidationError)
export class DomainErrorFilter implements ExceptionFilter<DomainValidationError> {
  catch(exception: DomainValidationError, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    response.status(HttpStatus.BAD_REQUEST).json({
      statusCode: HttpStatus.BAD_REQUEST,
      error: 'Bad Request',
      message: exception.message,
    });
  }
}
