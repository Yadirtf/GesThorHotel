import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import type { Response } from 'express';
import type { Observable } from 'rxjs';
import type { SesionDePeticion } from './con-sesion.decorador';

/** Lo de un hotel ajeno no queda en el navegador de quien le da soporte (ADR-0044), aunque la ruta lo deje guardar. */
export class SinGuardarParaSoporte implements NestInterceptor {
  intercept(contexto: ExecutionContext, siguiente: CallHandler): Observable<unknown> {
    const http = contexto.switchToHttp();
    const { sesion } = http.getRequest<{ sesion?: SesionDePeticion }>();
    if (sesion?.metodo === 'soporte') {
      http.getResponse<Response>().setHeader('Cache-Control', 'no-store');
    }
    return siguiente.handle();
  }
}
