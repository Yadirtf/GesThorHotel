import { Dinero, type Fecha } from '@gesthor/dominio';
import { type Conteo, conIndicadores, type Indicadores, sumar } from './indicadores';
import { diasDe, type Periodo } from '../../../compartido/dominio/periodo-de-informe';

/**
 * - `cerrado`: se cuentan las habitaciones que había al cerrarlo; varios días cerrados juntos llevan las mismas.
 * - `sin-cerrar`: ya pasó; se cuentan las habitaciones de hoy.
 * - `por-venir`: desde la noche que está corriendo. Todavía puede cambiar.
 * - `sin-datos`: de antes de que la sede usara el sistema. No cuenta en los totales.
 */
export const ESTADOS_DIA = ['cerrado', 'sin-cerrar', 'por-venir', 'sin-datos'] as const;
export type EstadoDia = (typeof ESTADOS_DIA)[number];

export interface DiaDelInforme extends Indicadores {
  readonly fecha: Fecha;
  readonly estado: EstadoDia;
}

/** Lo que se leyó de cada dueño: noches, cierres y habitaciones. */
export interface Lecturas {
  readonly vendidas: ReadonlyMap<Fecha, Omit<Conteo, 'habitaciones'>>;
  readonly primeraVendida: Fecha | null;
  /** Habitaciones activas al cerrar cada día. */
  readonly cerrados: ReadonlyMap<Fecha, number>;
  readonly primerCierre: Fecha | null;
  readonly activasHoy: number;
}

export interface InformeOcupacion {
  readonly dias: readonly DiaDelInforme[];
  /** Días que ya pasaron sin cerrarse: sus habitaciones son las de hoy. Los de antes del primer cierre ya no se cierran. */
  readonly sinCerrar: number;
  readonly cumplido: Indicadores;
  readonly porVenir: Indicadores;
}

const SIN_VENTAS = { vendidas: 0, sinLlegada: 0, ingreso: Dinero.cero() };

/** Ocupación, tarifa promedio e ingreso por habitación de cada día y del periodo (#110, ADR-0043). */
export function informeDeOcupacion(
  periodo: Periodo,
  noche: Fecha,
  lecturas: Lecturas,
): InformeOcupacion {
  const { vendidas, cerrados, activasHoy } = lecturas;
  const primero = primerDato(lecturas);
  const dias = diasDe(periodo).map((fecha): DiaDelInforme => {
    const estado = estadoDe(fecha, noche, cerrados, primero);
    const ventas = vendidas.get(fecha) ?? SIN_VENTAS;
    // Una habitación vendida existió, aunque hoy esté desactivada: la ocupación nunca pasa del 100 %.
    const habitaciones =
      estado === 'sin-datos' ? 0 : Math.max(cerrados.get(fecha) ?? activasHoy, ventas.vendidas);
    const sinLlegada = estado === 'por-venir' ? 0 : ventas.sinLlegada;
    return { fecha, estado, ...conIndicadores({ ...ventas, sinLlegada, habitaciones }) };
  });
  const sumarSi = (porVenir: boolean) =>
    conIndicadores(sumar(dias.filter((d) => (d.estado === 'por-venir') === porVenir)));
  return {
    dias,
    sinCerrar: dias.filter((d) => d.estado === 'sin-cerrar').length,
    cumplido: sumarSi(false),
    porVenir: sumarSi(true),
  };
}

function primerDato({ primeraVendida, primerCierre }: Lecturas): Fecha | null {
  if (primeraVendida === null || primerCierre === null) return primeraVendida ?? primerCierre;
  return primeraVendida < primerCierre ? primeraVendida : primerCierre;
}

function estadoDe(
  fecha: Fecha,
  noche: Fecha,
  cerrados: ReadonlyMap<Fecha, number>,
  primero: Fecha | null,
): EstadoDia {
  if (fecha >= noche) return 'por-venir';
  if (cerrados.has(fecha)) return 'cerrado';
  return primero === null || fecha < primero ? 'sin-datos' : 'sin-cerrar';
}
