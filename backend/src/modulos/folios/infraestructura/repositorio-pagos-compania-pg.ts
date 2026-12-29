import { fallo, type Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { ChoqueDeBase } from '../../../compartido/infraestructura/base-datos/choques';
import { compartir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import type { CreditoDeCompania } from '../../companias';
import type {
  CambiosPagosCompania,
  RepositorioPagosCompania,
} from '../aplicacion/puertos/pagos-compania';
import { type ErrorFolio, errorFolio } from '../dominio/errores-folio';
import { CHOQUES_PAGO_COMPANIA, guardarPago, leerPago } from './pagos-compania-pg';
import { posicionEnSede } from './deuda-pg';
import { esDeSuCaja, tieneCaja } from './su-caja-pg';
import { turnoDeFolios } from './turno-de-folios';

type Choque = (typeof CHOQUES_PAGO_COMPANIA)[keyof typeof CHOQUES_PAGO_COMPANIA];
const esChoque = (codigo: unknown): codigo is Choque =>
  (Object.values(CHOQUES_PAGO_COMPANIA) as unknown[]).includes(codigo);

/**
 * Lo que pagan las empresas, en PostgreSQL con gesthor_app y RLS. Con el turno de las cajas: si una se cerrara mientras
 * entra el pago, su esperado quedaría falso y un cierre no se corrige (ADR-0030).
 */
export class RepositorioPagosCompaniaPg implements RepositorioPagosCompania {
  constructor(
    private readonly ejecutor: EjecutorEmpresa,
    private readonly companias: CreditoDeCompania,
  ) {}

  async cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosPagosCompania) => Promise<Resultado<T, ErrorFolio>>,
  ): Promise<Resultado<T, ErrorFolio>> {
    const { usuarioId } = contexto;
    try {
      return await turnoDeFolios(this.ejecutor).ejecutar(contexto, (tx) =>
        trabajo({
          retenerEmpresa: (companiaId) => this.companias.retener(compartir(tx), companiaId),
          pago: (id) => leerPago(tx, id),
          enSede: (companiaId) => posicionEnSede(tx, companiaId),
          tieneCaja: () => tieneCaja(tx, usuarioId),
          esDeSuCaja: (pagoId) => esDeSuCaja(tx, usuarioId, 'pagos_compania', pagoId),
          anotar: (pago) => guardarPago(tx, pago),
          registrar: (evento) => registrarEventos(tx, [evento]),
        }),
      );
    } catch (causa) {
      const codigo: unknown = causa instanceof ChoqueDeBase ? causa.codigo : null;
      if (esChoque(codigo)) return fallo(errorFolio(codigo));
      throw causa;
    }
  }
}
