import { exito, fechaEn, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import { type LibresPorTipo, libresPorTipo } from '../dominio/disponibilidad';
import type { ErrorDisponibilidad } from '../dominio/errores-disponibilidad';
import { leerNoches } from '../dominio/noches';
import type { RepositorioEstadias } from './puertos/estadias';

/** Cuántas habitaciones de cada tipo quedan libres todas esas noches en la sede activa (#73). */
export class ConsultarDisponibilidad {
  constructor(
    private readonly estadias: RepositorioEstadias,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    pedidas: { readonly entrada: string; readonly salida: string },
  ): Promise<Resultado<readonly LibresPorTipo[], ErrorDisponibilidad>> {
    const noches = leerNoches(pedidas, fechaEn(this.reloj.ahora(), ZONA_HOTEL));
    if (!noches.ok) return noches;
    const { tipos, ocupadas } = await this.estadias.leer(contextoDe(solicitante), noches.valor);
    return exito(libresPorTipo(tipos, ocupadas));
  }
}
