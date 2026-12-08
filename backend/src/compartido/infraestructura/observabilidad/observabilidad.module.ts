import { Global, Module } from '@nestjs/common';
import { VigilarTasaErrores } from '../../aplicacion/observabilidad/vigilar-tasa-errores';
import { RELOJ, type Reloj } from '../../aplicacion/puertos/reloj';
import {
  REPORTADOR_ERRORES,
  type ReportadorErrores,
} from '../../aplicacion/puertos/reportador-errores';
import { CONFIGURACION, type Configuracion } from '../configuracion/configuracion';
import { crearReportadorRegistro } from './reportador-registro';
import { crearReportadorSentry } from './reportador-sentry';

/** Reporte de errores (Sentry si hay DSN) y vigilancia de la tasa de 5xx. */
@Global()
@Module({
  providers: [
    {
      provide: REPORTADOR_ERRORES,
      inject: [CONFIGURACION],
      useFactory: (configuracion: Configuracion): ReportadorErrores =>
        configuracion.dsnSentry
          ? crearReportadorSentry({
              dsn: configuracion.dsnSentry,
              entorno: configuracion.entorno,
              version: configuracion.version,
            })
          : crearReportadorRegistro(),
    },
    {
      provide: VigilarTasaErrores,
      inject: [RELOJ, REPORTADOR_ERRORES],
      useFactory: (reloj: Reloj, reportador: ReportadorErrores) =>
        new VigilarTasaErrores(reloj, reportador),
    },
  ],
  exports: [REPORTADOR_ERRORES, VigilarTasaErrores],
})
export class ObservabilidadModule {}
