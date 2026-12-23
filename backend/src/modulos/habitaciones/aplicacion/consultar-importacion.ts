import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type ErrorImportacion, errorImportacion } from '../dominio/errores-importacion';
import { comoSeVe, type Importacion, RECIENTE_MS } from '../dominio/importacion';
import type { RepositorioImportaciones } from './puertos/importaciones';

/** En qué va una carga de habitaciones (#78). */
export class ConsultarImportacion {
  constructor(
    private readonly importaciones: RepositorioImportaciones,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    importacionId: string,
  ): Promise<Resultado<Importacion, ErrorImportacion>> {
    const importacion = await this.importaciones.leer(contextoDe(solicitante), importacionId);
    return importacion
      ? exito(comoSeVe(importacion, this.reloj.ahora()))
      : fallo(errorImportacion('importacion.no_encontrada'));
  }

  /** La última del día, para quien salió de la pantalla antes de ver cómo terminó. */
  async ultima(solicitante: Solicitante): Promise<Importacion | null> {
    const ahora = this.reloj.ahora();
    const desde = new Date(ahora.getTime() - RECIENTE_MS);
    const importacion = await this.importaciones.ultima(contextoDe(solicitante), desde);
    return importacion && comoSeVe(importacion, ahora);
  }
}
