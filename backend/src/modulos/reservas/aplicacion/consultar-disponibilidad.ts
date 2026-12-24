import { exito, type Fecha, fechaEn, type Resultado, sumarDias } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import { sePuedeVender, type TipoCotizado, totalCon, tramosDe } from '../dominio/cotizacion';
import { cuantasLibres, type TipoConHabitaciones } from '../dominio/disponibilidad';
import { minimaIncumplida, type NochesConMinimo } from '../dominio/estancia-minima';
import type { ErrorDisponibilidad } from '../dominio/errores-disponibilidad';
import type { ErrorPrecio } from '../dominio/errores-reserva';
import { leerNoches, type Noches } from '../dominio/noches';
import { fechasCercanas, otrasFechas, ventanaCercana } from '../dominio/otras-fechas';
import type { RepositorioEstadias } from './puertos/estadias';
import type { LeerCompania } from './puertos/nombres';
import type { PlanOfrecido, PrecioDeEstadia, PreciosDeEstadia } from './puertos/precios-de-estadia';

export interface PedidoDeCotizacion {
  /** Sin fechas, esta noche. */
  readonly fechas: { readonly entrada: string; readonly salida: string } | null;
  readonly personas: number;
  /** Por cuál empresa viene: trae su convenio (#92). */
  readonly companiaId: string | null;
}

export interface Cotizacion extends Noches {
  readonly hoy: Fecha;
  readonly tipos: readonly TipoCotizado[];
  readonly planes: readonly PlanOfrecido[];
  /** Las noches que pide su entrada, si no las cumple: así no se vende ningún tipo. */
  readonly estanciaMinima: number | null;
  /** Solo si no se puede vender nada: las mismas noches, lo más cerca posible. */
  readonly otrasFechas: readonly Noches[];
}

interface PorCorrer extends Noches {
  readonly hoy: Fecha;
  readonly minimos: readonly NochesConMinimo[];
  readonly personas: number;
}

/** Qué se le puede ofrecer a esas personas en la sede activa, y a cuánto (#73, #80). */
export class ConsultarDisponibilidad {
  constructor(
    private readonly estadias: RepositorioEstadias,
    private readonly precios: PreciosDeEstadia,
    private readonly leerCompania: LeerCompania,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    { fechas, personas, companiaId }: PedidoDeCotizacion,
  ): Promise<Resultado<Cotizacion, ErrorDisponibilidad>> {
    const hoy = fechaEn(this.reloj.ahora(), ZONA_HOTEL);
    const leidas = leerNoches(fechas ?? { entrada: hoy, salida: sumarDias(hoy, 1) }, hoy);
    if (!leidas.ok) return leidas;
    const noches = leidas.valor;
    const contexto = contextoDe(solicitante);
    const [{ tipos, ocupadas }, compania] = await Promise.all([
      this.estadias.leer(contexto, noches, hoy),
      companiaId === null ? null : this.leerCompania(contexto, companiaId),
    ]);
    const { precios, minimos, planes } = await this.precios.cotizar(
      contexto,
      tipos.map(({ tipoId, capacidad }) => ({ tipoId, capacidad, personas, ...noches })),
      // A una archivada ya no se le vende: tampoco se ofrece su convenio.
      { companiaId: compania?.archivada === false ? companiaId : null },
    );
    const cotizados = tipos.map((tipo, i) =>
      this.conPlanes(cotizar(tipo, ocupadas, precios[i]), planes, personas),
    );
    const estanciaMinima = minimaIncumplida(noches, hoy, minimos);
    return exito({
      hoy,
      ...noches,
      estanciaMinima,
      tipos: cotizados,
      planes,
      otrasFechas:
        estanciaMinima === null && cotizados.some(sePuedeVender)
          ? []
          : await this.alternativas(
              contexto,
              { ...noches, hoy, minimos, personas },
              tipos.filter((_, i) => cotizados[i]?.problema === null),
            ),
    });
  }

  private conPlanes(
    tipo: TipoCotizado,
    planes: readonly PlanOfrecido[],
    personas: number,
  ): TipoCotizado {
    if (tipo.problema !== null) return tipo;
    return {
      ...tipo,
      planes: planes.map((plan) => ({
        planId: plan.planId,
        total: totalCon(tipo.tramos, (noche) => this.precios.conPlan(noche, plan, personas)),
      })),
    };
  }

  /** Correr las fechas solo ayuda a un tipo donde las personas caben, y si esas otras noches tienen precio. */
  private async alternativas(
    contexto: ContextoEmpresa,
    { hoy, minimos, personas, ...noches }: PorCorrer,
    tipos: readonly TipoConHabitaciones[],
  ): Promise<readonly Noches[]> {
    const ventana = ventanaCercana(noches);
    if (tipos.length === 0 || !ventana) return [];
    const fechas = fechasCercanas(noches, hoy, minimos);
    const [ocupaciones, { precios }] = await Promise.all([
      this.estadias.ocupaciones(contexto, ventana, hoy),
      this.precios.cotizar(
        contexto,
        fechas.flatMap((f) =>
          tipos.map(({ tipoId, capacidad }) => ({ tipoId, capacidad, personas, ...f })),
        ),
        // Solo si tienen precio: los planes no cambian eso.
        { companiaId: null },
      ),
    ]);
    const candidatas = fechas.map((f, i) => ({
      ...f,
      habitaciones: tipos.flatMap(({ habitaciones }, j) =>
        precios[i * tipos.length + j]?.ok ? habitaciones : [],
      ),
    }));
    return otrasFechas(noches, candidatas, ocupaciones);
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
    return { ...tipo, problema: null, total, tramos: tramosDe(noches), planes: [] };
  }
  const problema = precio?.error.codigo === 'estadia.no_caben' ? 'no-caben' : 'sin-precio';
  return { ...tipo, problema, total: null, tramos: [], planes: [] };
}
