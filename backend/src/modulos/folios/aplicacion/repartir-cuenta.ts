import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type ErrorFolio, errorFolio } from '../dominio/errores-folio';
import { cambiosDeReparto, conReparto, type PedidoDeReparto, repartoDe } from '../dominio/reparto';
import { quedaAFavor } from '../dominio/subcuentas';
import { quitaLoTrasladado } from '../dominio/traslado';
import type { RepositorioFolios } from './puertos/folios';
import { hoyEnHotel, type VistaFolio, vistaDe } from './vista-folio';

/**
 * Dice quién paga cada cargo: moverlo, dividirlo por porcentaje o volver a una sola cuenta (#96). Se puede
 * también en una reserva cancelada o terminada, porque no cambia lo que se debe en total. Con el check-out hecho, no (#102).
 */
export class RepartirCuenta {
  constructor(
    private readonly folios: RepositorioFolios,
    private readonly reloj: Reloj,
  ) {}

  ejecutar(
    solicitante: Solicitante,
    reservaId: string,
    pedido: PedidoDeReparto,
  ): Promise<Resultado<VistaFolio, ErrorFolio>> {
    return this.folios.cambiar<VistaFolio>(contextoDe(solicitante), async (cambios) => {
      const leida = await cambios.retener(reservaId);
      if (!leida) return fallo(errorFolio('folio.reserva_no_encontrada'));
      const instante = this.reloj.ahora();
      const hoy = hoyEnHotel(instante);
      const antes = vistaDe(leida, hoy);
      const cambian = cambiosDeReparto(leida.repartos, leida.movimientos, pedido);
      if (!cambian.ok) return cambian;
      if (cambian.valor.length === 0) return exito(antes);
      if (leida.cuenta.cierre) return fallo(errorFolio('folio.estadia_cerrada'));
      if (quitaLoTrasladado(leida, cambian.valor)) {
        return fallo(errorFolio('folio.deshacer_traslado'));
      }
      const repartos = conReparto(leida.repartos, cambian.valor);
      const despues = vistaDe({ ...leida, repartos }, hoy);
      if (quedaAFavor(antes.subcuentas, despues.subcuentas)) {
        return fallo(errorFolio('folio.reparto_deja_a_favor'));
      }
      await cambios.repartir(reservaId, repartos.version, cambian.valor);
      const delHospedaje = cambian.valor.find((c) => c.consumoId === null);
      const hospedaje = delHospedaje
        ? { antes: repartoDe(leida.repartos, null), ahora: delHospedaje.porcentajes }
        : null;
      await cambios.registrar({
        tipo: 'folios.cuenta-repartida',
        ocurridoEn: instante,
        carga: {
          ...{ reservaId, numero: leida.cuenta.numero, huespedId: leida.cuenta.huespedId },
          version: repartos.version,
          // De tamaño fijo: el detalle por consumo queda en `repartos_folio` con esta versión.
          ...{ hospedaje, consumos: cambian.valor.filter((c) => c.consumoId !== null).length },
          ...{ cuentasAntes: antes.cuentasEnUso, cuentas: despues.cuentasEnUso },
        },
      });
      return exito(despues);
    });
  }
}
