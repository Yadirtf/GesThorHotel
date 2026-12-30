import { Dinero, exito, repartirPorcentajes } from '@gesthor/dominio';

import { type Manejadores, renderizarApp } from './app-falsa';
import { conReservas, HOY, reservaDe } from './datos-reservas';

// Datos de ejemplo de los flujos de la cuenta (solo pruebas).
const RESERVA_ID = '40000000-0000-4000-8000-000000000001';
export const RUTA = `/reservas/${RESERVA_ID}/cuenta`;
export const FOLIO = 'GET /api/v1/reservas/{reservaId}/folio';
export const POR_ID = 'GET /api/v1/reservas/{reservaId}';
export const CONSUMO = 'POST /api/v1/reservas/{reservaId}/folio/consumos';
export const ANULAR_CONSUMO =
  'POST /api/v1/reservas/{reservaId}/folio/consumos/{movimientoId}/anulacion';
export const ANULAR_PAGO = 'POST /api/v1/reservas/{reservaId}/folio/pagos/{movimientoId}/anulacion';
export const PAGO = 'POST /api/v1/reservas/{reservaId}/folio/pagos';
export const DEVOLUCION = 'POST /api/v1/reservas/{reservaId}/folio/devoluciones';
export const TRASLADOS = 'GET /api/v1/reservas/{reservaId}/folio/traslados';

interface Renglon {
  readonly id: string;
  readonly tipo: 'consumo' | 'pago';
  readonly monto: string;
  readonly concepto: string | null;
  readonly medio: string | null;
  readonly cuenta: number | null;
  readonly porcentajes: readonly number[] | null;
  readonly registradoEn: string;
  readonly anulacion: { readonly anulaId: string; readonly motivo: string } | null;
}
export const renglon = (cambio: Partial<Renglon>): Renglon => ({
  id: crypto.randomUUID(),
  tipo: 'consumo',
  monto: '12000.00',
  concepto: '2 gaseosas',
  medio: null,
  registradoEn: new Date().toISOString(),
  anulacion: null,
  ...(cambio.tipo === 'pago'
    ? { cuenta: 1, porcentajes: null }
    : { cuenta: null, porcentajes: [100] }),
  ...cambio,
});
/** El renglón en contra con que la API anula otro. */
export const inversoDe = (original: Renglon, motivo: string): Renglon =>
  renglon({
    ...original,
    ...{ id: crypto.randomUUID(), monto: `-${original.monto}` },
    anulacion: { anulaId: original.id, motivo },
  });
const leer = (texto: string): Dinero => {
  const leido = Dinero.deTexto(texto);
  if (!leido.ok) throw new Error(texto);
  return leido.valor;
};
const suma = (montos: readonly string[]): Dinero =>
  montos.reduce((total, m) => total.sumar(leer(m)), Dinero.cero());

interface CuentaDeApi {
  readonly numero: number;
  readonly saldo: string;
  /** La factura que hay que hacer (#107). */
  readonly factura?: { readonly estado: string } | null;
}
export const AFUERA = { estado: 'pendiente_integracion' };

/** La cuenta como la arma la API: una noche de $ 180.000, o lo que cueste cancelar. */
export function folioDe(
  movimientos: readonly Renglon[] = [],
  {
    penalidad = null,
    aCargo = '0.00',
    noches = penalidad ? [] : [{ fecha: HOY, precio: '180000.00' }],
    ...cambio
  }: {
    penalidad?: string | null;
    admiteConsumos?: boolean;
    /** Lo que ahora debe la empresa (#101). */
    aCargo?: string;
    /** Su check-out (#102). */
    cierre?: object | null;
    noches?: readonly { fecha: string; precio: string }[];
    /** Irse antes (#102). */
    version?: number;
    saleDesde?: string;
    siSeVaHoy?: string | null;
  } = {},
) {
  const de = (tipo: string) => suma(movimientos.flatMap((m) => (m.tipo === tipo ? m.monto : [])));
  const trasladado = leer(aCargo);
  const alojamiento = suma(noches.map((n) => n.precio)).aTexto();
  const saldo = suma([alojamiento, penalidad ?? '0.00'])
    .sumar(de('consumo'))
    .restar(de('pago'))
    .restar(trasladado)
    .aTexto();
  // Cancelada, solo si ya pagó el cobro.
  const cobrada =
    penalidad !== null && penalidad !== '0.00' && !leer(saldo).esMayorQue(Dinero.cero());
  const factura = cambio.cierre || cobrada ? AFUERA : null;
  return {
    noches,
    penalidad,
    movimientos,
    totales: {
      alojamiento,
      consumos: de('consumo').aTexto(),
      pagos: de('pago').aTexto(),
      trasladado: trasladado.aTexto(),
    },
    saldo,
    ...{
      cuentas: [{ numero: 1, saldo, factura }] as readonly CuentaDeApi[],
      repartoHospedaje: [100] as readonly number[],
      versionReparto: 0,
    },
    admiteConsumos: penalidad === null,
    cierre: null as object | null,
    ...{ version: 2, saleDesde: '9999-12-31', siSeVaHoy: null as string | null },
    ...cambio,
  };
}

export const REPARTOS = 'POST /api/v1/reservas/{reservaId}/folio/repartos';
interface Cargo {
  readonly consumoId: string | null;
  readonly porcentajes: readonly number[];
}
/** Una API que divide de verdad: el saldo de cada cuenta sale de sus partes. */
export function folioDividido(
  movimientos: readonly Renglon[],
  cargos: readonly Cargo[],
  version = 1,
) {
  const folio = folioDe(movimientos);
  const de = (id: string | null) => cargos.find((c) => c.consumoId === id)?.porcentajes ?? [100];
  const hay = Math.max(...cargos.map((c) => c.porcentajes.length));
  const parte = (monto: string, partes: readonly number[], i: number) =>
    repartirPorcentajes(leer(monto), partes)[i] ?? Dinero.cero();
  const cuentas = Array.from({ length: hay }, (_, i) => ({
    numero: i + 1,
    saldo: movimientos
      .reduce(
        (saldo, m) =>
          m.tipo === 'consumo'
            ? saldo.sumar(parte(m.monto, de(m.id), i))
            : m.cuenta === i + 1
              ? saldo.restar(leer(m.monto))
              : saldo,
        parte('180000.00', de(null), i),
      )
      .aTexto(),
  }));
  return {
    ...folio,
    ...{ cuentas, repartoHospedaje: de(null), versionReparto: version },
    movimientos: movimientos.map((m) =>
      m.tipo === 'consumo' ? { ...m, porcentajes: de(m.id) } : m,
    ),
  };
}

/** Una API que guarda lo que le anotan, y no lo repite. */
export function conCuenta(cambio: Manejadores = {}, reserva: object = {}) {
  const movimientos: Renglon[] = [];
  const anotar = (tipo: Renglon['tipo']) => (cuerpo: unknown) => {
    const { movimientoId, monto, concepto, medio } = cuerpo as Record<string, string>;
    if (!movimientos.some(({ id }) => id === movimientoId)) {
      movimientos.push(
        renglon({
          ...{ id: movimientoId ?? '', tipo, monto: monto ?? '' },
          ...{ concepto: concepto ?? null, medio: medio ?? null },
        }),
      );
    }
    return exito(folioDe([...movimientos]));
  };
  return {
    movimientos,
    manejadores: {
      ...conReservas('folios.gestionar'),
      [POR_ID]: () => exito(reservaDe(reserva)),
      [FOLIO]: () => exito(folioDe([...movimientos])),
      [TRASLADOS]: () => exito({ empresa: null, desde: null, traslados: [] }),
      [CONSUMO]: anotar('consumo'),
      [PAGO]: anotar('pago'),
      ...cambio,
    } satisfies Manejadores,
  };
}
export const abrirCuenta = (cambio: Manejadores = {}, reserva: object = {}) => {
  const { manejadores, movimientos } = conCuenta(cambio, reserva);
  return { ...renderizarApp(RUTA, manejadores), movimientos };
};
