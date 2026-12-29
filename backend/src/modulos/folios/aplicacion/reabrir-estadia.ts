import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type ErrorFolio, errorFolio } from '../dominio/errores-folio';
import { aTiempoDeReabrir, type MotivoDeReabrir } from '../dominio/salida';
import { eventosDeSalida } from './eventos-de-salida';
import type { RepositorioFolios } from './puertos/folios';
import { hoyEnHotel, type VistaFolio, vistaDe } from './vista-folio';

export interface PedidoDeReabrir {
  readonly reservaId: string;
  /** La que se miraba: nunca se deshace otra. */
  readonly salidaId: string;
  readonly motivo: MotivoDeReabrir;
}

/** Un check-out hecho por error (#102). Lo que pasó queda anotado, y la habitación se vuelve a limpiar cuando se vaya. */
export class ReabrirEstadia {
  constructor(
    private readonly folios: RepositorioFolios,
    private readonly reloj: Reloj,
  ) {}

  ejecutar(
    solicitante: Solicitante,
    { reservaId, salidaId, motivo }: PedidoDeReabrir,
  ): Promise<Resultado<VistaFolio, ErrorFolio>> {
    const supervisa = solicitante.acceso.permisos.includes('reservas.deshacer_llegada');
    return this.folios.cambiar<VistaFolio>(contextoDe(solicitante), async (cambios) => {
      const leida = await cambios.retener(reservaId);
      if (!leida) return fallo(errorFolio('folio.reserva_no_encontrada'));
      const ahora = this.reloj.ahora();
      const hoy = hoyEnHotel(ahora);
      const { cierre } = leida.cuenta;
      if (cierre?.salidaId !== salidaId) {
        // El mismo pedido otra vez: ya quedó deshecha.
        return !cierre && (await cambios.reservaDeSalida(salidaId)) === reservaId
          ? exito(vistaDe(leida, hoy))
          : fallo(errorFolio('salida.no_registrada'));
      }
      if (!aTiempoDeReabrir(cierre, { ahora, hoy, supervisa })) {
        return fallo(errorFolio('salida.plazo_para_deshacer'));
      }
      const habitacion = await cambios.reabrir(reservaId);
      if (!habitacion) return fallo(errorFolio('salida.habitacion_ocupada'));
      for (const evento of eventosDeSalida(leida.cuenta, salidaId, habitacion, ahora, motivo)) {
        await cambios.registrar(evento);
      }
      const version = leida.cuenta.version + 1;
      return exito(vistaDe({ ...leida, cuenta: { ...leida.cuenta, version, cierre: null } }, hoy));
    });
  }
}
