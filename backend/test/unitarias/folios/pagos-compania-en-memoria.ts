import type { Dinero, Resultado } from '@gesthor/dominio';
import type { EventoDominio } from '../../../src/compartido/dominio/evento-dominio';
import { AnularPagoCompania } from '../../../src/modulos/folios/aplicacion/anular-pago-compania';
import type { RepositorioPagosCompania } from '../../../src/modulos/folios/aplicacion/puertos/pagos-compania';
import { RegistrarPagoCompania } from '../../../src/modulos/folios/aplicacion/registrar-pago-compania';
import type { ErrorFolio } from '../../../src/modulos/folios/dominio/errores-folio';
import type {
  MotivoDeAnular,
  PagoNuevo,
} from '../../../src/modulos/folios/dominio/lo-que-paga-una-empresa';
import { quien, uuid } from '../reservas/reservas-en-memoria';
import { ANDINOS } from './apoyo-trasladar';
import { HOY, pesos } from './folios-en-memoria';

export const como = (r: Resultado<Dinero, ErrorFolio>) =>
  r.ok ? r.valor.aTexto() : r.error.codigo;

/** Andinos debe $ 540.000 en la sede. */
export function pagosEnMemoria() {
  const estado = { pasado: pesos(540_000n), archivada: false, conCaja: true };
  const pagos: PagoNuevo[] = [];
  const eventos: EventoDominio[] = [];
  const suyos = new Set<string>();
  const sumar = (de: readonly PagoNuevo[]) => de.reduce((t, p) => t.sumar(p.monto), pesos(0n));
  const repositorio: RepositorioPagosCompania = {
    cambiar: (_, trabajo) =>
      trabajo({
        retenerEmpresa: (id) =>
          Promise.resolve(id === ANDINOS ? { archivada: estado.archivada } : null),
        pago: (id) => {
          const pago = pagos.find((p) => p.id === id);
          const inverso = pagos.find((p) => p.anulacion?.anulaId === id);
          return Promise.resolve(
            pago ? { ...pago, anuladoPor: inverso?.anulacion?.motivo ?? null } : null,
          );
        },
        enSede: () =>
          Promise.resolve({
            debe: estado.pasado.restar(sumar(pagos)),
            pasado: estado.pasado,
            retenido: sumar(pagos.filter((p) => p.retencion !== null)),
          }),
        tieneCaja: () => Promise.resolve(estado.conCaja),
        esDeSuCaja: (id) => Promise.resolve(suyos.has(id)),
        anotar: (pago) => Promise.resolve(void pagos.push(pago)),
        registrar: (evento) => Promise.resolve(void eventos.push(evento)),
      }),
  };
  const reloj = { ahora: () => new Date(`${HOY}T17:00:00Z`) };
  const registrar = new RegistrarPagoCompania(repositorio, reloj);
  const anular = new AnularPagoCompania(repositorio, reloj, () => uuid(9800 + pagos.length));
  const pago = { medio: 'transferencia', retencion: null } as const;
  return {
    ...{ estado, pagos, eventos, suyos, registrar, anular },
    pagar: async (
      n: number,
      monto: bigint,
      saldo = 540_000n,
      resto: Partial<Parameters<RegistrarPagoCompania['ejecutar']>[1]> = {},
    ) =>
      como(
        await registrar.ejecutar(quien, {
          ...{ pagoId: uuid(n), companiaId: ANDINOS, monto: pesos(monto) },
          ...{ saldoVisto: pesos(saldo), ...pago, ...resto },
        } as Parameters<RegistrarPagoCompania['ejecutar']>[1]),
      ),
    quitar: async (
      n: number,
      motivo: MotivoDeAnular = 'repetido',
      { propios = true, companiaId = ANDINOS } = {},
    ) => como(await anular.ejecutar(quien, { companiaId, pagoId: uuid(n), motivo }, propios)),
  };
}
