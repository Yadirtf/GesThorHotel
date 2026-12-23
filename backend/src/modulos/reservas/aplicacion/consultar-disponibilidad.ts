import { exito, type Fecha, fechaEn, type Resultado, sumarDias } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import { sePuedeVender, type TipoCotizado, tramosDe } from '../dominio/cotizacion';
import { cuantasLibres, type TipoConHabitaciones } from '../dominio/disponibilidad';
import { minimaIncumplida, type NochesConMinimo } from '../dominio/estancia-minima';
import type { ErrorDisponibilidad } from '../dominio/errores-disponibilidad';
import type { ErrorPrecio } from '../dominio/errores-reserva';
import { leerNoches, type Noches } from '../dominio/noches';
import { otrasFechas, ventanaCercana } from '../dominio/otras-fechas';
import type { RepositorioEstadias } from './puertos/estadias';
import type { PrecioDeEstadia, PreciosDeEstadia } from './puertos/precios-de-estadia';

export interface PedidoDeCotizacion {
  /** Sin fechas, esta noche. */
  readonly fechas: { readonly entrada: string; readonly salida: string } | null;
  readonly personas: number;
}

export interface Cotizacion extends Noches {
  readonly hoy: Fecha;
  readonly tipos: readonly TipoCotizado[];
  /** Las noches que pide su entrada, si no las cumple: así no se vende ningún tipo. */
  readonly estanciaMinima: number | null;
  /** Solo si no se puede vender nada: las mismas noches, lo más cerca posible. */
  readonly otrasFechas: readonly Noches[];
}

/** Qué se le puede ofrecer a esas personas en la sede activa, y a cuánto (#73, #80). */
export class ConsultarDisponibilidad {
  constructor(
    private readonly estadias: RepositorioEstadias,
    private readonly precios: PreciosDeEstadia,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    { fechas, personas }: PedidoDeCotizacion,
  ): Promise<Resultado<Cotizacion, ErrorDisponibilidad>> {
    const hoy = fechaEn(this.reloj.ahora(), ZONA_HOTEL);
    const leidas = leerNoches(fechas ?? { entrada: hoy, salida: sumarDias(hoy, 1) }, hoy);
    if (!leidas.ok) return leidas;
    const noches = leidas.valor;
    const contexto = contextoDe(solicitante);
    const { tipos, ocupadas } = await this.estadias.leer(contexto, noches);
    const { precios, minimos } = await this.precios.cotizar(
      contexto,
      tipos.map(({ tipoId, capacidad }) => ({ tipoId, capacidad, personas, ...noches })),
    );
    const cotizados = tipos.map((tipo, i) => cotizar(tipo, ocupadas, precios[i]));
    const estanciaMinima = minimaIncumplida(noches, hoy, minimos);
    return exito({
      hoy,
      ...noches,
      estanciaMinima,
      tipos: cotizados,
      otrasFechas:
        estanciaMinima === null && cotizados.some(sePuedeVender)
          ? []
          : await this.alternativas(contexto, noches, hoy, tipos, cotizados, minimos),
    });
  }

  private async alternativas(
    contexto: ContextoEmpresa,
    noches: Noches,
    hoy: Fecha,
    tipos: readonly TipoConHabitaciones[],
    cotizados: readonly TipoCotizado[],
    minimos: readonly NochesConMinimo[],
  ): Promise<readonly Noches[]> {
    // Correr las fechas solo ayuda a un tipo donde las personas caben y que ya tiene precio.
    const servirian = tipos.flatMap(({ habitaciones }, i) =>
      cotizados[i]?.problema === null ? habitaciones : [],
    );
    const ventana = ventanaCercana(noches);
    if (servirian.length === 0 || !ventana) return [];
    const ocupaciones = await this.estadias.ocupaciones(contexto, ventana);
    return otrasFechas(noches, hoy, servirian, ocupaciones, minimos);
  }
}

function cotizar(
  { tipoId, nombre, capacidad, habitaciones }: TipoConHabitaciones,
  ocupadas: ReadonlySet<string>,
  precio: Resultado<PrecioDeEstadia, ErrorPrecio> | undefined,
): TipoCotizado {
  const tipo = { tipoId, nombre, capacidad, libres: cuantasLibres(habitaciones, ocupadas) };
  if (precio?.ok) {
    const { total, noches } = precio.valor;
    return { ...tipo, problema: null, total, tramos: tramosDe(noches) };
  }
  const problema = precio?.error.codigo === 'estadia.no_caben' ? 'no-caben' : 'sin-precio';
  return { ...tipo, problema, total: null, tramos: [] };
}
