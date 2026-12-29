import type { Resultado } from '@gesthor/dominio';
import type { VistaFolio } from '../../../src/modulos/folios/aplicacion/vista-folio';
import type { ErrorFolio } from '../../../src/modulos/folios/dominio/errores-folio';
import type {
  CreditoDisponible,
  MotivoDeTraslado,
} from '../../../src/modulos/folios/dominio/traslado';
import { quien, uuid } from '../reservas/reservas-en-memoria';
import { cuentaDe, foliosEnMemoria, HOY, pesos, RESERVA } from './folios-en-memoria';

export const [ANDINOS, OTRA] = [uuid(700), uuid(701)];
export const fiada = (cupo: bigint | null = null, deuda = 0n): CreditoDisponible => ({
  archivada: false,
  credito: { plazoDias: 30, cupo: cupo === null ? null : pesos(cupo) },
  deuda: pesos(deuda),
});
export const como = (r: Resultado<VistaFolio, ErrorFolio>) =>
  r.ok ? r.valor.totales.saldo.aTexto() : r.error.codigo;

/** Tres noches de $ 180.000 que paga Andinos. */
export function armar(
  cuenta: Parameters<typeof cuentaDe>[1] = { companiaId: ANDINOS },
  entrada = HOY,
) {
  const m = foliosEnMemoria(cuentaDe(entrada, cuenta));
  m.empresas.set(ANDINOS, fiada());
  m.empresas.set(OTRA, fiada());
  const pasar = async (n: number, saldo = 540_000n, resto: object = {}, autoriza = false) => {
    const pedido = { trasladoId: uuid(n), reservaId: RESERVA, cuenta: 1, companiaId: ANDINOS };
    return como(
      await m.trasladar.ejecutar(
        quien,
        { ...pedido, saldoVisto: pesos(saldo), ...resto },
        autoriza,
      ),
    );
  };
  const deshacer = async (trasladoId = uuid(1), motivo: MotivoDeTraslado = 'cambio-la-cuenta') =>
    como(await m.deshacer.ejecutar(quien, RESERVA, { trasladoId, motivo }));
  const consumo = async (n: number, monto = 5_000n) =>
    m.cargar.ejecutar(
      quien,
      { movimientoId: uuid(n), reservaId: RESERVA, concepto: 'Agua', monto: pesos(monto) },
      false,
    );
  return { ...m, pasar, deshacer, consumo };
}
