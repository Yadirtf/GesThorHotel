import { randomUUID } from 'node:crypto';
import type { Provider } from '@nestjs/common';
import {
  REPORTADOR_ERRORES,
  type ReportadorErrores,
} from '../../../compartido/aplicacion/puertos/reportador-errores';
import { RELOJ, type Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { ConsultarImportacion } from '../aplicacion/consultar-importacion';
import { ProcesarImportacion } from '../aplicacion/procesar-importacion';
import {
  REPOSITORIO_IMPORTACIONES,
  type RepositorioImportaciones,
} from '../aplicacion/puertos/importaciones';
import { SolicitarImportacion } from '../aplicacion/solicitar-importacion';
import { ImportacionesPg } from './importaciones-pg';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición de la carga de habitaciones desde Excel (#78). */
export const PROVEEDORES_IMPORTACION: Provider[] = [
  {
    provide: REPOSITORIO_IMPORTACIONES,
    inject: [EJECUTOR_EMPRESA],
    useFactory: (ejecutor: EjecutorEmpresa | null): RepositorioImportaciones =>
      ejecutor
        ? new ImportacionesPg(ejecutor)
        : { leer: sinBase, ultima: sinBase, cambiar: sinBase },
  },
  ...[SolicitarImportacion, ProcesarImportacion].map((Caso) => ({
    provide: Caso,
    inject: [REPOSITORIO_IMPORTACIONES, RELOJ, REPORTADOR_ERRORES],
    useFactory: (
      importaciones: RepositorioImportaciones,
      reloj: Reloj,
      reportador: ReportadorErrores,
    ) => new Caso(importaciones, reloj, randomUUID, reportador),
  })),
  {
    provide: ConsultarImportacion,
    inject: [REPOSITORIO_IMPORTACIONES, RELOJ],
    useFactory: (importaciones: RepositorioImportaciones, reloj: Reloj) =>
      new ConsultarImportacion(importaciones, reloj),
  },
];
