import type { CodigoModulo } from '@gesthor/catalogo';
import { type Resultado, exito, fallo } from '@gesthor/dominio';
import type { CodigoErrorDerecho } from './errores-derecho';
import {
  finDeCortesia,
  motivoValido,
  MS_DIA,
  type Movimiento,
  type MovimientoNuevo,
  type Situacion,
} from './movimiento';
import { cubren, type Tramo, tramosDe, unir } from './vigencia';

export interface PeticionCortesia {
  readonly modulos: readonly CodigoModulo[];
  readonly origen: 'prueba' | 'regalo';
  readonly motivo: string;
  /** Días de Colombia, contando el de hoy. */
  readonly dias: number;
  readonly solicitudId: string;
}

/** Cuántas veces el tope de una prueba puede recibir de cortesía una sede, en total, de un mismo módulo. */
const VECES_EL_TOPE = 2;

/**
 * Lo que falta por otorgar de una prueba o un regalo (#74). La misma solicitud no otorga dos veces, ni siquiera
 * después de apagar. De lo pedido se salta lo que la sede ya tiene todo ese tiempo, como una dependencia pagada.
 */
export function faltantesDeCortesia(
  { origen, dias, solicitudId, ...peticion }: PeticionCortesia,
  modulos: readonly CodigoModulo[],
  { movimientos, ahora }: Situacion,
): Resultado<readonly MovimientoNuevo[], CodigoErrorDerecho> {
  const motivo = peticion.motivo.trim();
  if (!motivoValido(motivo)) return fallo('derecho.motivo_invalido');
  if (!Number.isInteger(dias) || dias < 1) return fallo('derecho.vigencia_invalida');
  const previos = movimientos.filter((m) => m.solicitudId === solicitudId);
  if (previos.length > 0) {
    return esLaMisma({ origen, dias, modulos }, previos, movimientos)
      ? exito([])
      : fallo('derecho.solicitud_en_conflicto');
  }
  const venceEn = finDeCortesia(ahora, dias);
  const pedido: Tramo = { desde: ahora.getTime(), hasta: venceEn.getTime() };
  const faltan = modulos.filter((m) => !cubren(unir(tramosDe(movimientos, m)), pedido));
  if (faltan.length === 0) return fallo('derecho.ya_cubierto');
  return exito(
    faltan.map((modulo) => ({
      modulo,
      tipo: 'otorgar',
      origen,
      desde: ahora,
      venceEn,
      motivo,
      pagoRef: null,
      solicitudId,
    })),
  );
}

/** Si lo ya dado es lo que se vuelve a pedir. Lo que entonces se saltó, la sede ya lo tenía todo ese tiempo. */
function esLaMisma(
  { origen, dias, modulos }: Pick<PeticionCortesia, 'origen' | 'dias' | 'modulos'>,
  previos: readonly Movimiento[],
  movimientos: readonly Movimiento[],
): boolean {
  const [primero] = previos;
  if (!primero) return false;
  const venceEn = finDeCortesia(primero.desde, dias);
  const pedido: Tramo = { desde: primero.desde.getTime(), hasta: venceEn.getTime() };
  const deAntes = movimientos.slice(0, movimientos.indexOf(primero));
  return (
    previos.every(
      (m) =>
        m.origen === origen &&
        modulos.includes(m.modulo) &&
        m.venceEn?.getTime() === venceEn.getTime(),
    ) &&
    modulos.every(
      (modulo) =>
        previos.some((m) => m.modulo === modulo) || cubren(unir(tramosDe(deAntes, modulo)), pedido),
    )
  );
}

/** Los límites que cuidan que lo gratis no reemplace al plan. */
export function problemaDeCortesia(
  { origen, dias }: PeticionCortesia,
  nuevos: readonly MovimientoNuevo[],
  { movimientos }: Situacion,
  diasMaximos: number,
): CodigoErrorDerecho | null {
  if (dias > diasMaximos) return 'derecho.dias_excedidos';
  const yaProbado = ({ modulo }: MovimientoNuevo) =>
    movimientos.some((m) => m.modulo === modulo && m.tipo === 'otorgar' && m.origen === 'prueba');
  // En otra sede del hotel lo impide la base, que las ve todas.
  if (origen === 'prueba' && nuevos.some(yaProbado)) return 'derecho.prueba_ya_usada';
  const tope = VECES_EL_TOPE * diasMaximos * MS_DIA;
  const resultante = [...movimientos, ...nuevos];
  return nuevos.some(({ modulo }) => deCortesia(resultante, modulo) > tope)
    ? 'derecho.tope_acumulado'
    : null;
}

/** Tiempo de cortesía de un módulo, contando una sola vez lo que se dio encimado y sin lo que se cortó. */
function deCortesia(movimientos: readonly Movimiento[], modulo: CodigoModulo): number {
  const tramos = tramosDe(movimientos, modulo);
  const gratis = [...(tramos.get('prueba') ?? []), ...(tramos.get('regalo') ?? [])];
  let total = 0;
  let contadoHasta = -Infinity;
  for (const { desde, hasta } of gratis.toSorted((a, b) => a.desde - b.desde)) {
    total += Math.max(0, hasta - Math.max(desde, contadoHasta));
    contadoHasta = Math.max(contadoHasta, hasta);
  }
  return total;
}
