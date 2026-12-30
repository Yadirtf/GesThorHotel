import { type Dinero, exito, fallo, fechaEn, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import { type BloqueoConHabitaciones, type Bloqueo, sinConfirmar } from '../dominio/bloqueo';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import { cuantasPorTipo } from '../dominio/grupo';
import type { Noches } from '../dominio/noches';
import { sumar } from './precio-de-venta';
import type { RepositorioBloqueos } from './puertos/bloqueos';
import type { RepositorioGrupos } from './puertos/grupos';
import type {
  LeerCompania,
  NombresDeCompanias,
  NombresDeHuespedes,
  NombresDelInventario,
} from './puertos/nombres';
import { vistaDeGrupo, type VistaGrupo } from './vista-grupo';
import type { NombrarReservas, VistaReserva } from './vista-reserva';

const MAXIMO_EN_LISTA = 50;
const SIN_NOMBRES: ReadonlyMap<string, string> = new Map();

export interface GrupoEnLista extends VistaGrupo, Noches {
  readonly habitaciones: number;
  readonly apartadas: number;
}

/** Unas habitaciones apartadas, con sus noches y hasta cuándo. */
export interface VistaBloqueo extends Pick<Bloqueo, 'bloqueoId' | 'entrada' | 'salida' | 'hasta'> {
  readonly habitaciones: readonly {
    readonly tipoId: string;
    readonly tipo: string;
    readonly cuantas: number;
  }[];
}

export interface GrupoCompleto extends VistaGrupo {
  /** La que responde (#246): al agregar se cotiza con su convenio. null: responde una persona, o nadie. */
  readonly empresa: {
    readonly companiaId: string;
    readonly nit: string | null;
    /** No se le puede vender ni apartar más. */
    readonly archivada: boolean;
  } | null;
  readonly reservas: readonly VistaReserva[];
  /** De las que siguen en pie; con PIN, solo de las que se ven. */
  readonly total: Dinero;
  /** Lo que sigue apartado, sin vender. */
  readonly apartadas: readonly VistaBloqueo[];
}

/** Los grupos de la sede activa (#93). */
export class ConsultarGrupos {
  constructor(
    private readonly grupos: RepositorioGrupos,
    private readonly bloqueos: RepositorioBloqueos,
    private readonly inventario: NombresDelInventario,
    private readonly huespedes: NombresDeHuespedes,
    private readonly companias: NombresDeCompanias,
    private readonly leerCompania: LeerCompania,
    private readonly nombrar: NombrarReservas,
    private readonly reloj: Reloj,
  ) {}

  async vigentes(
    solicitante: Solicitante,
  ): Promise<{ readonly grupos: readonly GrupoEnLista[]; readonly hayMas: boolean }> {
    const contexto = contextoDe(solicitante);
    const hoy = this.hoy();
    const leidos = await this.grupos.vigentes(contexto, hoy, MAXIMO_EN_LISTA + 1);
    const pagina = leidos.slice(0, MAXIMO_EN_LISTA);
    const ids = new Set(pagina.flatMap(({ responsableId }) => responsableId ?? []));
    const empresas = new Set(pagina.flatMap(({ companiaId }) => companiaId ?? []));
    const [huespedes, companias] = await Promise.all([
      this.huespedes.leer(contexto, [...ids]),
      this.companias.leer(contexto, [...empresas]),
    ]);
    return {
      grupos: pagina.map((grupo) => ({
        ...vistaDeGrupo(
          grupo,
          { huespedes, companias },
          { salida: grupo.salida, cancelada: false },
          hoy,
        ),
        ...{ entrada: grupo.entrada, salida: grupo.salida },
        ...{ habitaciones: grupo.habitaciones, apartadas: grupo.apartadas },
      })),
      hayMas: leidos.length > MAXIMO_EN_LISTA,
    };
  }

  /** `soloEnPie` responde como si no existiera cuando ya terminó o se canceló todo. */
  async uno(
    solicitante: Solicitante,
    grupoId: string,
    soloEnPie: boolean,
  ): Promise<Resultado<GrupoCompleto, ErrorReserva>> {
    const contexto = contextoDe(solicitante);
    const hoy = this.hoy();
    const [grupo, vivos] = await Promise.all([
      this.grupos.leer(contexto, grupoId),
      this.bloqueos.vivosDe(contexto, grupoId, hoy),
    ]);
    const enPie = (grupo?.reservas ?? []).filter((r) => r.cancelacion === null);
    const vigentes = enPie.filter((r) => r.salida >= hoy);
    const sinNada = vigentes.length === 0 && vivos.length === 0;
    if (!grupo || (soloEnPie && sinNada)) {
      return fallo(errorReserva('grupo.no_encontrado'));
    }
    const { responsableId, companiaId } = grupo;
    const [reservas, huespedes, compania, nombres] = await Promise.all([
      this.nombrar.ejecutar(contexto, soloEnPie ? vigentes : grupo.reservas),
      this.huespedes.leer(contexto, responsableId === null ? [] : [responsableId]),
      companiaId === null ? null : this.leerCompania(contexto, companiaId),
      vivos.length === 0 ? SIN_NOMBRES : this.inventario.leer(contexto, [contexto.sedeActivaId]),
    ]);
    const companias = new Map(compania && companiaId ? [[companiaId, compania.razonSocial]] : []);
    // Mientras algo no termine, el nombre se usa para cumplirles.
    const estadia = { salida: hoy, cancelada: sinNada };
    return exito({
      ...vistaDeGrupo(grupo, { huespedes, companias }, estadia, hoy),
      empresa:
        companiaId === null || !compania
          ? null
          : { companiaId, nit: compania.nit, archivada: compania.archivada },
      reservas,
      total: sumar(soloEnPie ? vigentes : enPie),
      apartadas: vivos.map((b) => vistaDeBloqueo(b, nombres)),
    });
  }

  private hoy() {
    return fechaEn(this.reloj.ahora(), ZONA_HOTEL);
  }
}

const vistaDeBloqueo = (
  { bloqueoId, entrada, salida, hasta, habitaciones }: BloqueoConHabitaciones,
  nombres: ReadonlyMap<string, string>,
): VistaBloqueo => ({
  ...{ bloqueoId, entrada, salida, hasta },
  habitaciones: [...cuantasPorTipo(sinConfirmar(habitaciones))]
    .map(([tipoId, cuantas]) => ({ tipoId, tipo: nombres.get(tipoId) ?? '', cuantas }))
    .sort((a, b) => a.tipo.localeCompare(b.tipo, 'es')),
});
