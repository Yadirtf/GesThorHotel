import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type ErrorFolio, errorFolio } from '../dominio/errores-folio';
import { estaVigente } from '../dominio/folio';
import { impideSalir } from '../dominio/salida';
import { eventosDeSalida } from './eventos-de-salida';
import type { RepositorioFolios } from './puertos/folios';
import { hoyEnHotel, type VistaFolio, vistaDe } from './vista-folio';

export interface PedidoDeSalida {
  readonly reservaId: string;
  /** Lo genera la app: repetirlo no registra dos veces. */
  readonly salidaId: string;
}

/**
 * El check-out (#102, ADR-0035): el huésped se va con cada cuenta en cero y su habitación queda sucia. Con el turno de la
 * cuenta y el de las ventas tomados, nadie le carga nada mientras tanto.
 */
export class CerrarEstadia {
  constructor(
    private readonly folios: RepositorioFolios,
    private readonly reloj: Reloj,
  ) {}

  ejecutar(
    solicitante: Solicitante,
    { reservaId, salidaId }: PedidoDeSalida,
    /** Una que terminó o se canceló responde igual que si no existiera, y nadie sale antes de su día. */
    conPin = false,
  ): Promise<Resultado<VistaFolio, ErrorFolio>> {
    return this.folios.cambiar<VistaFolio>(contextoDe(solicitante), async (cambios) => {
      const leida = await cambios.retener(reservaId);
      const instante = this.reloj.ahora();
      const hoy = hoyEnHotel(instante);
      if (!leida || (conPin && !estaVigente(leida.cuenta, hoy))) {
        return fallo(errorFolio('folio.reserva_no_encontrada'));
      }
      const antes = vistaDe(leida, hoy);
      const { cierre } = leida.cuenta;
      if (cierre) {
        return cierre.salidaId === salidaId
          ? exito(antes)
          : fallo(errorFolio('salida.ya_registrada'));
      }
      const deQuien = await cambios.reservaDeSalida(salidaId);
      if (deQuien) {
        return fallo(errorFolio(deQuien === reservaId ? 'salida.deshecha' : 'salida.id_en_uso'));
      }
      const impide = impideSalir(leida.cuenta, antes.subcuentas, hoy, conPin);
      if (impide) return fallo(errorFolio(impide));
      const hecha = await cambios.cerrar(reservaId, salidaId);
      for (const evento of eventosDeSalida(leida.cuenta, salidaId, hecha, instante)) {
        await cambios.registrar(evento);
      }
      const version = leida.cuenta.version + 1;
      const cuenta = { ...leida.cuenta, version, cierre: hecha.cierre };
      return exito(vistaDe({ ...leida, cuenta }, hoy));
    });
  }
}
