import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { ErrorTarifas } from '../dominio/errores-tarifas';
import {
  aplicarCambios,
  cambiosDePrecio,
  leerPrecios,
  olvidaPersonas,
  type PrecioPedido,
} from '../dominio/politica-precios';
import type { PrecioTipo } from '../dominio/tarifario';
import type { RepositorioTarifas } from './puertos/tarifario';

/** Pone o cambia el precio base de varios tipos: todos o ninguno. Los que no llegan quedan como están. */
export class CambiarTarifasBase {
  constructor(
    private readonly tarifas: RepositorioTarifas,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    pedidos: readonly (PrecioPedido & { readonly precio: string })[],
  ): Promise<Resultado<readonly PrecioTipo[], ErrorTarifas>> {
    const leidos = leerPrecios(pedidos);
    if (!leidos.ok) return leidos;
    return this.tarifas.cambiar(contextoDe(solicitante), async (c, { base }) => {
      const olvido = olvidaPersonas(leidos.valor, base);
      if (olvido) return fallo(olvido);
      const precios = cambiosDePrecio(leidos.valor, base);
      if (precios.length === 0) return exito(base);
      await c.cambiarBase(precios);
      await c.registrar({
        tipo: 'tarifas.base-cambiada',
        ocurridoEn: this.reloj.ahora(),
        carga: { precios },
      });
      return exito(aplicarCambios(base, precios));
    });
  }
}
