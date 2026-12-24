import { type Dinero, exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type ErrorCaja, errorCaja } from '../dominio/errores-caja';
import { leerBase } from '../dominio/turno-caja';
import type { RepositorioCaja } from './puertos/caja';

/** Abre la caja de quien pide con el efectivo que recibe (#97). El mismo pedido repetido no abre otra. */
export class AbrirCaja {
  constructor(
    private readonly cajas: RepositorioCaja,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    { turnoId, ...pedido }: { readonly turnoId: string; readonly base: Dinero },
  ): Promise<Resultado<null, ErrorCaja>> {
    const base = leerBase(pedido.base);
    if (!base.ok) return base;
    return this.cajas.cambiar<null>(contextoDe(solicitante), async (cambios) => {
      const previo = (await cambios.turno(turnoId))?.turno;
      if (previo) {
        if (previo.abiertoPor !== solicitante.cuentaId) return fallo(errorCaja('caja.id_en_uso'));
        if (previo.cierre) return fallo(errorCaja('caja.ya_cerrada'));
        return previo.base.esIgualA(base.valor) ? exito(null) : fallo(errorCaja('caja.ya_abierta'));
      }
      if (await cambios.abierto(solicitante.cuentaId)) return fallo(errorCaja('caja.ya_abierta'));
      await cambios.abrir(turnoId, base.valor);
      await cambios.registrar({
        tipo: 'folios.caja-abierta',
        ocurridoEn: this.reloj.ahora(),
        carga: { turnoId, base: base.valor },
      });
      return exito(null);
    });
  }
}
